'use strict';
// The mercenaries (rooms2.js) and their captain as people: five bodies of one build, each in the clothes and with the weapon of its
// trade, a strip of the same blue-green cloth round the right arm of all of them.
//   MF.build(type) -> a figure: { group, step(dt, o), blow(), flinch(), tend(), rest(t), tip(out), hulls }
//     step: o = { pos, yaw, foe (a point it faces up to, or null), run (moving of its own will), dn (0 up; else the seconds it still lies, Infinity) }
//   MF.HIT[type]: the seconds from the start of a blow to the moment it lands or leaves the weapon
// The feet stand where they are set down and only leave the ground to step (legs()), hands and feet are reached for by two bones
// (reach()), a skirt or a cloak hangs from its hem's upper edge and is pushed aside by the legs under it (Cloth).
// The shapes are made once for each type and shared by every figure of it; facing is +z, the right hand on -x.
(function () {
  const U = G.U, MF = (G.MercFigs = {}), hyp = Math.hypot, PI = Math.PI;
  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const LIN = {}, lin = (h) => LIN[h] || (LIN[h] = (() => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; })());
  const nz = (x, y, z) => G.avatar.B.nz(x, y, z), nz2 = (x, y, z) => G.avatar.B.nz2(x, y, z);

  // ==== making shapes ==============================================================================================================
  // Every shape carries its colour on its corners. Four surfaces: cloth, hide (leather), steel, and skin (what is smooth: skin, hair,
  // wood, paper, glass); one mesh for each of them on a bone.
  const MATS = {};
  function mat(k) {
    if (MATS[k]) return MATS[k];
    const o = { cloth: { roughness: 0.95 }, hide: { roughness: 0.78 }, steel: { roughness: 0.62, metalness: 0.72 }, skin: { roughness: 0.68 }, gloss: { roughness: 0.3 } }[k];
    const m = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, vertexColors: true }, o)); m.name = 'merc_' + k;
    const KC = G.avatar.KC, tx = { cloth: ['weave', 0.55], hide: ['leather', 0.5], steel: ['steel', 0.5] }[k];
    if (tx) KC.grain(m, tx[0], tx[1]);
    return (MATS[k] = m);
  }
  const sheetMat = (k) => MATS['2' + k] || (MATS['2' + k] = (() => { const m = mat(k).clone(); m.side = THREE.DoubleSide; m.name = 'merc_' + k; return m; })());
  // a carved solid: fn a distance, col(x, y, z, nx, ny, nz) -> [r, g, b], darker where it closes on itself; drop(x, y, z): left out
  // (carveG: the same a little at a time, a breath at each yield, for what is made behind the game: keepfigs.js)
  function carve(fn, lo, hi, cell, col, o) { const q = carveG(fn, lo, hi, cell, col, o); let r; do r = q.next(); while (!r.done); return r.value; }
  function* carveG(fn, lo, hi, cell, col, o) {
    o = o || {};
    const g = yield* G.GFX.S.meshG(fn, lo, hi, cell), P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, n0 = P.length / 3;
    const map = new Int32Array(n0).fill(-1), idx = []; let n = 0;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2];
      if (o.drop && o.drop((P[a * 3] + P[b * 3] + P[c * 3]) / 3, (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3, (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3)) continue;
      for (const v of [a, b, c]) { if (map[v] < 0) map[v] = n++; idx.push(map[v]); }
    }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), cl = new Float32Array(n * 3), k = o.uv || 5, aok = o.ao === undefined ? 0.6 : o.ao;
    for (let v = 0; v < n0; v++) {
      const j = map[v]; if (j < 0) continue; if (v % 700 === 0) yield;
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], nx = N[v * 3], ny = N[v * 3 + 1], nz1 = N[v * 3 + 2], ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz1);
      pos[j * 3] = x; pos[j * 3 + 1] = y; pos[j * 3 + 2] = z; nor[j * 3] = nx; nor[j * 3 + 1] = ny; nor[j * 3 + 2] = nz1;
      if (ay > ax && ay > az) { uv[j * 2] = x * k; uv[j * 2 + 1] = z * k; } else if (ax > az) { uv[j * 2] = z * k; uv[j * 2 + 1] = y * k; } else { uv[j * 2] = x * k; uv[j * 2 + 1] = y * k; }
      let oc = 0; if (aok) for (const h of [0.01, 0.028]) oc += Math.max(0, h - fn(x + nx * h, y + ny * h, z + nz1 * h)) / h;
      const c = col(x, y, z, nx, ny, nz1), f = 1 - aok * Math.min(1, oc * 0.5);
      cl[j * 3] = c[0] * f; cl[j * 3 + 1] = c[1] * f; cl[j * 3 + 2] = c[2] * f;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    out.setIndex(idx); g.dispose(); return out;
  }
  // a dye: uneven, paler where it is rubbed (n up or an edge), dark with dirt below `low`
  const dye = (hex, o) => { o = o || {}; const c = lin(hex), w = o.wear === undefined ? 0.12 : o.wear, d = o.dirt || 0, mud = lin(0x2e261c); return (x, y, z, nx, ny) => {
    const a = nz2(x * 5 + (o.s || 0), y * 5, z * 5), b = nz(x * 17, y * 17 + (o.s || 0), z * 17), k = 1 + w * (0.8 * a + 0.5 * b + 0.5 * Math.max(0, ny || 0));
    let r = [c[0] * k, c[1] * k, c[2] * k]; if (d) r = mix(r, mud, d * ss(o.low + 0.18, o.low - 0.04, y + 0.06 * a)); return r; }; };
  // one colour (or a dye) laid on a plain shape
  function tone(g, c) {
    const f = typeof c === 'function' ? c : null, k = f ? null : Array.isArray(c) ? c : lin(c), P = g.attributes.position, N = g.attributes.normal, a = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { const v = f ? f(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)) : k; a[i * 3] = v[0]; a[i * 3 + 1] = v[1]; a[i * 3 + 2] = v[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  }
  const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion();
  const put = (g, x, y, z, rx, ry, rz, sx, sy, sz) => g.applyMatrix4(_m.compose(V3(x, y, z), _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0)), V3(sx === undefined ? 1 : sx, sy === undefined ? sx === undefined ? 1 : sx : sy, sz === undefined ? sx === undefined ? 1 : sx : sz)));
  // (put with its y along n)
  const along = (g, p, n, spin) => { _q.setFromUnitVectors(V3(0, 1, 0), n.clone().normalize()); if (spin) _q.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), spin)); return g.applyMatrix4(_m.compose(p, _q, V3(1, 1, 1))); };
  const box = (w, h, d, r) => G.GFX.makeRbox(w, h, d, r === undefined ? Math.min(w, h, d) * 0.22 : r, 1);
  const cyl = (r1, r2, h, n) => new THREE.CylinderGeometry(r1, r2, h, n || 12, 1);
  const ball = (r, n) => new THREE.SphereGeometry(r, n || 10, Math.ceil((n || 10) * 0.7));
  const lathe = (pts, n) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(1e-4, p[0]), p[1])), n || 16);
  const tube = (pts, r, n, m, shut) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V3(p[0], p[1], p[2])), !!shut, 'centripetal'), n || pts.length * 4, r, m || 6, !!shut);
  const grad = (fn, p) => { const h = 0.003; return V3(fn(p.x + h, p.y, p.z) - fn(p.x - h, p.y, p.z), fn(p.x, p.y + h, p.z) - fn(p.x, p.y - h, p.z), fn(p.x, p.y, p.z + h) - fn(p.x, p.y, p.z - h)).normalize(); };
  // the nearest point of a solid's surface, and the way it faces there
  const onto = (fn, p) => { p = p.clone(); let n = grad(fn, p); for (let i = 0; i < 6; i++) { p.addScaledVector(n, -fn(p.x, p.y, p.z)); n = grad(fn, p); } return { p, n }; };
  // a strap w wide and th thick laid on a solid through the points
  function strap(fn, pts, w, th, col, o) {
    o = o || {}; const shut = !!o.shut, n = o.n || pts.length * 5, cv = new THREE.CatmullRomCurve3(pts.map((p) => V3(p[0], p[1], p[2])), shut, 'centripetal'), S0 = [], M = Math.max(8, n);
    for (let i = 0; i <= M; i++) S0.push(onto(fn, cv.getPoint(i / M)));
    if (shut) S0[M] = { p: S0[0].p.clone(), n: S0[0].n.clone() };
    for (let k = 0; k < 2; k++) for (let i = 1; i < M; i++) S0[i].n.add(S0[i - 1].n).add(S0[i + 1].n).normalize();
    const c2 = new THREE.CatmullRomCurve3(S0.map((s) => s.p), false, 'centripetal');
    const path = (t) => { const x = Math.min(M - 1e-6, Math.max(0, t * M)), i = Math.floor(x), f = x - i; return { p: c2.getPoint(t), n: S0[i].n.clone().lerp(S0[i + 1].n, f).normalize() }; };
    const f = typeof col === 'function' ? col : dye(col, { wear: 0.15 });
    return G.avatar.KC.band(path, w, th, n, { lift: o.lift === undefined ? -th * 0.3 : o.lift, crown: o.crown || 0, tile: [0.2, 0.2], col: (u, v, p, q) => { const c = f(p.x, p.y, p.z, q.x, q.y, q.z), e = o.edge === undefined ? 0.82 : o.edge; return Math.abs(u - 0.5) > 0.4 ? [c[0] * e, c[1] * e, c[2] * e] : c; }, edges: shut ? { v0: false, v1: false } : undefined });
  }
  // a plate of steel or a panel of cloth: KC.sheet with its outside away from the point c, whichever way f runs round
  function plate(f, o, c) {
    const q = G.avatar.KC.at(f, 0.5, 0.5), flip = q.n.dot(q.p.clone().sub(c || V3(0, q.p.y, 0))) < 0, col = o.col;
    return G.avatar.KC.sheet(flip ? (u, v) => f(1 - u, v) : f, Object.assign({ th: 0.004, rim: 0.01, tile: [0.25, 0.25] }, o, flip ? { col: (u, v, p, n) => col(1 - u, v, p, n) } : null));
  }
  // a buckle on a surface at p facing n, its bar across the strap's run d
  function buckle(p, n, d, w, h, col) {
    const Y = n.clone().normalize(), X = d.clone().addScaledVector(Y, -d.dot(Y)).normalize(), Z = V3().crossVectors(X, Y), t = 0.0035, L = [];
    for (const s of [-1, 1]) { L.push(put(box(h, t * 1.6, t * 1.6, t * 0.5), 0, 0, s * w / 2)); L.push(put(box(t * 1.6, t * 1.6, w, t * 0.5), s * h / 2, 0, 0)); }
    L.push(put(box(h * 0.8, t, t, t * 0.3), -h * 0.05, t, 0));
    const g = cat(L.map((q) => tone(q, col || 0xa8a49a))); return g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(p.clone().addScaledVector(Y, 0.004)));
  }
  const rivet = (p, n, r, col) => tone(along(put(ball(1, 7), 0, 0, 0, 0, 0, 0, r, r * 0.6, r), p, n), col || 0xb0aca2);
  // a carved shape several of them share, made once in white (only its own shade on it) and dyed for each
  const SHARED = {};
  const same = (key, make) => SHARED[key] || (SHARED[key] = make());
  const WHITE = () => [1, 1, 1];
  function tint(g0, col) { const g = g0.clone(), k = g0.attributes.color.array; tone(g, col); const a = g.attributes.color.array; for (let i = 0; i < a.length; i++) a[i] *= k[i]; return g; }
  // several shapes as one
  function cat(list) {
    list = list.filter(Boolean); let nv = 0, ni = 0;
    for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3).fill(1), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let o = 0, oi = 0;
    for (const g of list) {
      const A = g.attributes, n = A.position.count; pos.set(A.position.array.subarray(0, n * 3), o * 3); nor.set(A.normal.array.subarray(0, n * 3), o * 3);
      if (A.uv) uv.set(A.uv.array.subarray(0, n * 2), o * 2); if (A.color) col.set(A.color.array.subarray(0, n * 3), o * 3);
      if (g.index) { const I = g.index.array, m = g.index.count; for (let i = 0; i < m; i++) idx[oi + i] = I[i] + o; oi += m; } else { for (let i = 0; i < n; i++) idx[oi + i] = o + i; oi += n; }
      o += n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); return g;
  }
  // the same shape for the other side
  function mirror(g) {
    const m = g.clone(), p = m.attributes.position, n = m.attributes.normal; if (!m.index) m.setIndex(Array.from({ length: p.count }, (_, i) => i)); const ix = m.index;
    for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
    for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
    return m;
  }

  // ==== the body common to all: distances of its parts in their bones' frames (g: the thickness of what is worn) ===================
  const B0 = { body: 0.95, chest: 0.12, head: 0.58, shx: 0.235, shy: 0.47, L1: 0.3, L2: 0.29, hipx: 0.1, hipy: -0.06, T1: 0.43, T2: 0.385, sole: 0.075 };
  const BODY = B0; // (a kit may bring bones of its own lengths: K.B, keepfigs.js)
  // Clothes, belts and plates are all laid out on one broad frame; what each bone carries is then drawn in to the build of whose it is
  // (avatar.js drawnIn, shapeFn: rows of [height, breadth, depth]). K.build: C the trunk (height over the pelvis), S E the arms, T the
  // thighs, at: the shoulders' joint [x, y] once drawn in, fall and round: how the shoulders slope, gear(v): what keeps its own shape on his back
  const BUILD = {
    C: [[-0.6, 1, 1], [-0.2, 0.96, 0.97], [0.03, 0.89, 0.93], [0.16, 0.87, 0.91], [0.4, 0.86, 0.91], [0.5, 0.83, 0.9], [0.62, 0.8, 0.9], [0.72, 0.94, 1]],
    S: [[0.1, 0.78, 0.8], [-0.05, 0.79, 0.81], [-0.17, 0.83, 0.85], [-0.3, 0.9, 0.9]], E: [[0.06, 0.88, 0.88], [-0.02, 0.89, 0.89], [-0.12, 0.92, 0.93], [-0.27, 1, 1]],
    T: [[0.08, 0.93, 0.93], [-0.15, 0.93, 0.94], [-0.32, 0.98, 0.98], [-0.45, 1, 1]], at: [0.192, 0.456], fall: 0.03, round: 0.012 };
  const build = (o) => Object.assign({}, BUILD, o);
  // the letter of a bone's part, and a shape on it drawn in
  const PART = { chest: 'C', body: 'B', sh: 'S', el: 'E', hip: 'T' }, HERE = new THREE.Matrix4(), partOf = (K, b) => { const p = PART[b.replace(/[01]$/, '')]; return p && K.build[p === 'B' ? 'C' : p] ? p : null; };
  const drawn = (K, b, g) => { const p = K.build && partOf(K, b); return p ? G.avatar.drawnIn(g, HERE, K.build, p) : g; };
  // the rest of him to match: his shoulders' joints, where his cloth is sewn on
  // (scy: the height his hands are reckoned from stays as it was; arms: how he stands about was laid out for the broad frame - his hands hang nearer his sides, his elbows not so far out)
  function settle(type, K, arms) {
    const q = K.build; if (!q) return; const b = K.B || BODY; K.B = Object.assign({}, b, { scy: b.shy, shx: q.at[0], shy: q.at[1] });
    if (arms) for (const n of ['idle', 'rest', 'run']) { const p = K.P[n]; if (!p) continue; for (const [h, e, s] of [['R', 're', -1], ['L', 'le', 1]]) { if (p[h][0] * s > 0.24) p[h] = [s * Math.max(0.24, p[h][0] * s - 0.03), p[h][1], p[h][2]]; p[e] = [p[e][0] * 0.65, p[e][1], p[e][2]]; } }
    for (const d of K.cloths) { const p = partOf(K, d.bone); if (!p || d.over) continue; const f = G.avatar.shapeFn(q, p), t = d.top, v = V3(); d.top = (u) => { v.set(...t(u)); f(v); return [v.x, v.y, v.z]; }; }
  }
  const TEAL = 0x3f9c92;
  const S = () => G.GFX.S;
  const torso = (s, x, y, z, g) => {
    const ax = Math.abs(x); let d = s.ell(ax, y, z, 0, 0.31, 0.002, 0.182 + g, 0.235, 0.116 + g);
    d = s.smin(d, s.ell(ax, y, z, 0, 0.06, 0, 0.15 + g, 0.2, 0.108 + g), 0.09);
    d = s.smin(d, s.cap(ax, y, z, 0.05, 0.492, -0.012, 0.212, 0.468, -0.002, 0.056 + g), 0.05);
    return s.smin(d, s.cap(ax, y, z, 0, 0.5, -0.012, 0, 0.56, -0.008, 0.062 + g), 0.04);
  };
  const upperArm = (s, x, y, z, g) => s.smin(s.ell(x, y, z, 0, -0.02, 0, 0.066 + g, 0.088 + g, 0.07 + g), s.cone(x, y, z, 0, -0.04, 0, 0, -0.3, 0, 0.056 + g, 0.047 + g), 0.05);
  const foreArm = (s, x, y, z, g) => s.smin(s.cone(x, y, z, 0, 0, 0, 0, -0.12, 0.002, 0.046 + g, 0.047 + g), s.cone(x, y, z, 0, -0.12, 0.002, 0, -0.27, 0, 0.047 + g, 0.032 + g), 0.03);
  const thigh = (s, x, y, z, g) => s.smin(s.cone(x, y, z, 0, 0.01, 0, 0.004, -0.2, 0.006, 0.094 + g, 0.084 + g), s.cone(x, y, z, 0.004, -0.2, 0.006, 0, -0.43, 0, 0.084 + g, 0.061 + g), 0.04);
  const shin = (s, x, y, z, g) => s.smin(s.sph(x, y, z, 0, 0, 0.004, 0.06 + g), s.smin(s.ell(x, y, z, 0, -0.13, -0.014, 0.056 + g, 0.15, 0.064 + g), s.cone(x, y, z, 0, -0.05, 0, 0, -0.39, 0, 0.05 + g, 0.038 + g), 0.04), 0.04);
  const hipsD = (s, x, y, z, g) => { const ax = Math.abs(x); return s.smin(s.ell(ax, y, z, 0, 0.0, 0, 0.166 + g, 0.15, 0.12 + g), s.sph(ax, y, z, 0.092, -0.07, 0, 0.098 + g), 0.06); };
  // a foot in a boot: the ankle at 0, the sole at -0.075
  const bootD = (s, x, y, z) => { let d = s.cone(x, y, z, 0, 0.04, -0.004, 0, -0.03, -0.012, 0.052, 0.05); d = s.smin(d, s.ell(x, y, z, 0, -0.032, -0.045, 0.043, 0.045, 0.045), 0.03); d = s.smin(d, s.cone(x, y, z, 0, -0.01, 0.01, 0.004, -0.038, 0.125, 0.045, 0.036), 0.03); d = s.smax(d, -0.066 - y, 0.006); return Math.min(d, s.box(x, y, z, 0.002, -0.066, 0.04, 0.047, 0.009, 0.128, 0.008), s.box(x, y, z, 0, -0.062, -0.055, 0.041, 0.013, 0.034, 0.006)); };
  // the left hand closed round a rod (the rod along z through GRIP, the thumb's side +z, the knuckles -y, the palm toward the body: -x), or open at rest
  const GRIP = [-0.02, -0.072, 0];
  const handG = (open, cuff) => same('hand' + (open ? 'o' : 'f') + (cuff ? 'c' : ''), () => {
    const s = S(), F = [];
    for (let i = 0; i < 4; i++) {
      const z = -0.031 + i * 0.0205, k = [0.92, 1, 1.03, 0.98][i];
      F.push(open ? [[0.008, -0.075, z], [0.006, -0.108 * k, z * 1.05], [-0.006, -0.135 * k, z * 1.05], [-0.022, -0.15 * k, z]] : [[0.01, -0.08, z], [0.0, -0.101, z], [-0.027, -0.1, z], [-0.047, -0.08, z], [-0.041, -0.06, z]]);
    }
    const T = open ? [[0.0, -0.03, 0.03], [-0.014, -0.058, 0.052], [-0.02, -0.088, 0.052]] : [[0.004, -0.032, 0.032], [-0.022, -0.046, 0.05], [-0.046, -0.066, 0.045]];
    const fn = (x, y, z) => {
      let d = s.box(x, y, z, 0.007, -0.05, 0, 0.0175, 0.04, 0.041, 0.015);
      d = s.smin(d, s.cone(x, y, z, 0, 0.03, 0, 0.002, -0.02, 0, 0.031, 0.031), 0.02);
      for (const f of F) d = s.smin(d, s.chain(x, y, z, f, 0.0118, 0.0098, 0.004), 0.005);
      d = s.smin(d, s.chain(x, y, z, T, 0.0145, 0.0115, 0.004), 0.008);
      if (cuff) d = s.smin(d, s.cone(x, y, z, 0, 0.062, 0, 0, 0.004, 0, 0.047, 0.037), 0.012);
      return s.smax(d, y - 0.046, 0.004);
    };
    return carve(fn, [-0.075, open ? -0.17 : -0.125, -0.065], [0.06, cuff ? 0.08 : 0.055, 0.075], 0.0082, WHITE, { uv: 7, ao: 0.8 });
  });

  // ==== the way it stands and moves ================================================================================================
  let QM = null;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], sc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = (a) => { const l = hyp(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const setQ = (o, q) => o.quaternion.set(q[0], q[1], q[2], q[3]);
  // two bones from A to T, the joint between them toward pole; fold: -1 an elbow (the second bone folds to the first's +z), 1 a knee.
  // q the first bone's turn, x the second's bend about its own x, far: how much of the way is left when T is out of reach
  function reach(A, T, l1, l2, pole, fold) {
    const v = sub(T, A), d0 = hyp(v[0], v[1], v[2]), t = d0 > 1e-6 ? sc(v, 1 / d0) : [0, -1, 0], d = U.clamp(d0, Math.abs(l1 - l2) + 0.02, l1 + l2 - 1e-3), c = U.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), a = Math.acos(c);
    let p = sub(pole, sc(t, dot(pole, t))); if (hyp(p[0], p[1], p[2]) < 1e-4) p = cross(t, [1, 0, 0]); p = nrm(p);
    const u = add(sc(t, Math.cos(a)), sc(p, Math.sin(a))), E = add(A, sc(u, l1)), f = nrm(sub(add(A, sc(t, d)), E)), Y = sc(u, -1);
    // (the second bone folds away from the pole: an elbow's fold is the first bone's +z, a knee's its -z)
    let zz = sub(f, sc(u, dot(f, u))); zz = hyp(zz[0], zz[1], zz[2]) > 1e-5 ? nrm(zz) : sc(p, -1); if (fold > 0) zz = sc(zz, -1);
    return { q: QM.basis(cross(Y, zz), Y, zz), x: fold * Math.acos(U.clamp(dot(u, f), -1, 1)), far: d0 - d, E, f };
  }
  // a pose: y the pelvis' height, px pz where it stands over the feet, b its lean, bt its turn, c t the chest's further lean and turn,
  // cr its tilt; R the grip of the right hand and L the left hand, both from the middle of the shoulders; RD LD the way a held thing
  // points (the thumb's side), RK LK the knuckles' way (rk lk: how far that is kept to; else the wrist follows the arm); rf lf 1: an
  // empty hand, in line with the arm; on 1: the left hand is on the right one's weapon, o along it; re le: the elbows' way; hp hy the
  // head's nod and turn; f0 f1: where the right and left foot stand ([x, z, turn]); aim: how far the arms follow the foe up and down;
  // the bow's: dr the hand on the string, dw how far it is drawn, ar an arrow in the hand; SN the way the shield faces; tk what is only
  // taken out for a while (a bandage) is in the hand
  const DEF = { y: 0.93, px: 0, pz: 0, b: 0.03, bt: 0, br: 0, c: 0.02, t: 0, cr: 0, R: [-0.27, -0.5, 0.1], L: [0.27, -0.5, 0.1], RD: [0, 0.2, 1], LD: [0, 0.2, 1], RK: [0, -1, 0], LK: [0, -1, 0], rk: 0, lk: 0, rf: 1, lf: 1, on: 0, o: 0, re: [-0.6, -0.4, -0.7], le: [0.6, -0.4, -0.7], hp: 0, hy: 0, f0: [-0.13, -0.02, -0.18], f1: [0.13, 0.05, 0.18], aim: 0, dr: 0, dw: 0, ar: 0, tk: 0, SN: [0.2, 0.05, 1] };
  const pose = (o, from) => Object.assign({}, from || DEF, o);
  const KEYS = Object.keys(DEF);
  function blend(a, b, k) {
    if (k <= 0) return a; if (k >= 1) return b; const o = {};
    for (const n of KEYS) { const x = a[n], y = b[n]; o[n] = typeof x === 'number' ? x + (y - x) * k : x === y ? x : [x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k]; }
    return o;
  }
  // keys: [seconds, pose or null (whatever it would be doing), how it gets there: 0 eased, 1 gathering speed, 2 slowing down]
  function along2(keys, t, base) {
    let i = 1; while (i < keys.length - 1 && t > keys[i][0]) i++;
    const a = keys[i - 1], b = keys[i], k = U.clamp((t - a[0]) / (b[0] - a[0]), 0, 1), e = b[2] === 1 ? k * k : b[2] === 2 ? 1 - (1 - k) * (1 - k) : k * k * (3 - 2 * k);
    return blend(a[1] || base, b[1] || base, e);
  }
  // a skirt, a coat's tails, a cloak: a sheet hung from a bone, worked out anew each frame: it hangs down whatever the body leans, lags a
  // little behind, and is pushed out by the legs. d: { bone, n across, m down, top(u) -> [x, y, z], out(u) -> [x, y, z], len(u), flare, folds, deep, mat, col(u, v), shut, stiff, legs }
  function Cloth(d, share) {
    const n = d.n, m = d.m, c = n + 1, N = c * (m + 1); this.d = d; this.c = c; this.N = N;
    this.p = new Float32Array(N * 3); this.nor = new Float32Array(N * 3); this.big = new Float32Array(N * 3); this.r = new Float32Array(N * 3); this.fresh = true;
    if (!share.tops) { share.tops = []; for (let i = 0; i < c; i++) { const u = i / n; share.tops.push({ t: d.top(u), o: nrm(d.out(u)), L: d.len(u), f: (d.deep || 0) * Math.cos(u * PI * 2 * (d.folds || 4) + (d.fo || 0)) }); }
      const uv = new Float32Array(N * 2), col = new Float32Array(N * 3), idx = [], w = d.wide || 1.2, L0 = d.len(0.5), gk = d.grain || 5;
      for (let j = 0; j <= m; j++) for (let i = 0; i < c; i++) { const k = j * c + i, v = j / m, q = d.col(i / n, v); uv[k * 2] = i / n * w * gk; uv[k * 2 + 1] = v * L0 * gk; col[k * 3] = q[0]; col[k * 3 + 1] = q[1]; col[k * 3 + 2] = q[2]; }
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * c + i, b = a + 1, e = a + c; idx.push(a, e, b, b, e, e + 1); }
      share.uv = new THREE.BufferAttribute(uv, 2); share.col = new THREE.BufferAttribute(col, 3); share.idx = new THREE.BufferAttribute(new Uint16Array(idx), 1); }
    this.T = share.tops;
    const g = (this.g = new THREE.BufferGeometry()), pa = new THREE.BufferAttribute(this.p, 3), na = new THREE.BufferAttribute(this.nor, 3); pa.setUsage(THREE.DynamicDrawUsage); na.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('uv', share.uv); g.setAttribute('color', share.col); g.setIndex(share.idx); g.boundingSphere = new THREE.Sphere(V3(0, 0.8, 0), 1.9);
    const h = (this.h = new THREE.BufferGeometry()), ha = new THREE.BufferAttribute(this.big, 3); ha.setUsage(THREE.DynamicDrawUsage); h.setAttribute('position', ha); h.setIndex(share.idx); h.boundingSphere = g.boundingSphere;
    this.mesh = new THREE.Mesh(g, sheetMat(d.mat)); this.mesh.castShadow = true;
  }
  // (what a leg has pushed out hangs on from there: nothing lower down goes back in under it; and the cloth does not stretch)
  Cloth.prototype.hang = function (q) {
    const d = this.d, c = this.c, m = d.m, p = this.p, R = this.r, T = this.T;
    for (let i = 0; i < c; i++) {
      const o = QM.rot(q, T[i].o), seg = T[i].L / m * 1.12; let e0 = 0;
      for (let j = 1; j <= m; j++) {
        const k = (j * c + i) * 3, u = k - c * 3; let e = (p[k] - R[k]) * o[0] + (p[k + 1] - R[k + 1]) * o[1] * 0 + (p[k + 2] - R[k + 2]) * o[2];
        if (e < e0) { const a = (e0 - e) * 0.94; p[k] += o[0] * a; p[k + 2] += o[2] * a; e = e0 * 0.94 + e * 0.06; } e0 = Math.max(0, e);
        const x = p[k] - p[u], y = p[k + 1] - p[u + 1], z = p[k + 2] - p[u + 2], l = hyp(x, y, z); if (l > seg) { const f = seg / l; p[k] = p[u] + x * f; p[k + 1] = p[u + 1] + y * f; p[k + 2] = p[u + 2] + z * f; }
      }
    }
  };
  // O, q: its bone in the figure's space; caps: [a, b, ra, rb] what it must stay outside of; w: the way it is blown (against its walk)
  Cloth.prototype.step = function (dt, O, q, caps, w) {
    if (this.base) { // (a panel lying on another sheet: that one's points, a little further out)
      const B = this.base, q0 = this.d.over, w0 = B.c - 1, P = this.p, Q = this.nor; for (let j = 0; j <= this.d.m; j++) for (let i = 0; i < this.c; i++) { const a = (((q0.c0 + i) % w0) + w0) % w0, k = (j * this.c + i) * 3, s = ((j + (q0.r0 || 0)) * B.c + a) * 3, u = QM.rot(q, B.T[a].o); for (let e = 0; e < 3; e++) { P[k + e] = B.p[s + e] + u[e] * q0.out; Q[k + e] = B.nor[s + e]; } }
      this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true; return;
    }
    const d = this.d, c = this.c, m = d.m, p = this.p, nor = this.nor, T = this.T, dn = nrm(add(sc(QM.rot(q, [0, -1, 0]), d.stiff || 0.3), [0, -1 + (d.stiff || 0.3), 0]));
    for (let i = 0; i < c; i++) {
      const s = T[i], A = add(O, QM.rot(q, s.t)), o = QM.rot(q, s.o);
      for (let j = 0; j <= m; j++) {
        const v = j / m, k = (j * c + i) * 3, f = s.L * (d.flare || 0) * Math.pow(v, 1.2) + s.f * Math.min(1, v * 2), b = s.L * v * v, l = s.L * v;
        const x = A[0] + dn[0] * l + o[0] * f + w[0] * b, y = A[1] + dn[1] * l + o[1] * f + w[1] * b, z = A[2] + dn[2] * l + o[2] * f + w[2] * b;
        this.r[k] = x; this.r[k + 1] = y; this.r[k + 2] = z;
        if (this.fresh || j === 0) { p[k] = x; p[k + 1] = y; p[k + 2] = z; } else { const e = 1 - Math.exp(-dt * (34 - 22 * v)); p[k] += (x - p[k]) * e; p[k + 1] += (y - p[k + 1]) * e; p[k + 2] += (z - p[k + 2]) * e; }
      }
    }
    this.fresh = false;
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 1; j <= m; j++) for (let i = 0; i < c; i++) {
        const k = (j * c + i) * 3, o = T[i].o;
        for (const C of caps) {
          const a = C[0], b = C[1], ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], h = U.clamp(((p[k] - a[0]) * ex + (p[k + 1] - a[1]) * ey + (p[k + 2] - a[2]) * ez) / (ex * ex + ey * ey + ez * ez), 0, 1), r = C[2] + (C[3] - C[2]) * h;
          let x = p[k] - a[0] - ex * h, y = p[k + 1] - a[1] - ey * h, z = p[k + 2] - a[2] - ez * h; const l = hyp(x, y, z); if (l >= r) continue;
          const oo = QM.rot(q, o), el = hyp(ex, ey, ez) || 1, ea = (oo[0] * ex + oo[1] * ey + oo[2] * ez) / el / el; x += (oo[0] - ex * ea) * r * 0.8; y += (oo[1] - ey * ea) * r * 0.8; z += (oo[2] - ez * ea) * r * 0.8; const g = hyp(x, y, z) || 1, P0 = [a[0] + ex * h, a[1] + ey * h, a[2] + ez * h];
          p[k] = P0[0] + x / g * r; p[k + 1] = P0[1] + y / g * r; p[k + 2] = P0[2] + z / g * r;
        }
        if (p[k + 1] < 0.012) p[k + 1] = 0.012;
      }
      if (!d.free) this.hang(q);
      // (and draws its neighbours along)
      if (!pass) for (let j = 1; j <= m; j++) for (let i = d.shut ? 0 : 1; i < (d.shut ? c : c - 1); i++) { const k = (j * c + i) * 3, a = (j * c + (i ? i - 1 : c - 2)) * 3, b = (j * c + (i < c - 1 ? i + 1 : 1)) * 3; for (let e = 0; e < 3; e++) p[k + e] += ((p[a + e] + p[b + e]) / 2 - p[k + e]) * 0.4; }
    }
    if (d.shut) for (let j = 0; j <= m; j++) for (let e = 0; e < 3; e++) p[(j * c + c - 1) * 3 + e] = p[j * c * 3 + e];
    for (let j = 0; j <= m; j++) for (let i = 0; i < c; i++) {
      const k = (j * c + i) * 3, l = (j * c + (i ? i - 1 : d.shut ? c - 2 : 0)) * 3, r = (j * c + (i < c - 1 ? i + 1 : d.shut ? 1 : c - 1)) * 3, u = ((j ? j - 1 : 0) * c + i) * 3, b = ((j < m ? j + 1 : m) * c + i) * 3;
      const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[b] - p[u], by = p[b + 1] - p[u + 1], bz = p[b + 2] - p[u + 2];
      const x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax, g = hyp(x, y, z) || 1;
      nor[k] = x / g; nor[k + 1] = y / g; nor[k + 2] = z / g; for (let e = 0; e < 3; e++) this.big[k + e] = p[k + e] + nor[k + e] * 0.014;
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = this.h.attributes.position.needsUpdate = true;
  };

  // ==== a figure ===================================================================================================================
  const BONES = ['body', 'chest', 'head', 'sh0', 'el0', 'ha0', 'sh1', 'el1', 'ha1', 'hip0', 'kn0', 'ft0', 'hip1', 'kn1', 'ft1', 'wep', 'off'];
  const KIT = {}; // type -> { bones: { bone: { surface: shape, hull } }, cloths, tip, P (poses) }
  const TYPE = {}; // type -> the function that makes its kit (below)
  // what a type's maker is given: put shapes on a bone's surface; `both`: made for the left side and mirrored to the right
  function kitOf(type) {
    if (KIT[type]) return KIT[type];
    const parts = {}, K = { bones: {}, cloths: [], shares: [] };
    const on = (bone, surf, ...gs) => { const b = parts[bone] || (parts[bone] = {}); (b[surf] || (b[surf] = [])).push(...gs.filter(Boolean)); };
    K.on = on; K.both = (bone, surf, ...gs) => { for (const g of gs) { on(bone + '1', surf, g); on(bone + '0', surf, mirror(g)); } };
    TYPE[type](K); if (K.build) K.build.id = 'merc_' + type;
    for (const b in parts) {
      const o = (K.bones[b] = {}), all = [];
      for (const s in parts[b]) { o[s] = drawn(K, b, cat(parts[b][s])); o[s].userData.shared = true; all.push(o[s]); }
      // (its outline for an ally's mark: the same shape a finger's breadth fatter all round, thin things as well as thick)
      const h = cat(all), p = h.attributes.position.array, n = h.attributes.normal.array; for (let i = 0; i < p.length; i++) p[i] += n[i] * 0.014;
      const hg = new THREE.BufferGeometry(); hg.setAttribute('position', h.attributes.position); hg.setIndex(h.index); hg.computeBoundingSphere(); hg.userData.shared = true; o.hull = hg;
    }
    settle(type, K, type !== 'captain'); delete K.on; delete K.both; return (KIT[type] = K);
  }
  const WQ = [0.5, 0.5, 0.5, 0.5]; // (set below: a weapon's own axes in the hand)
  function Figure(type) {
    if (!QM) { QM = G.avatar.QM; const q = QM.basis([1, 0, 0], [0, 0, 1], [0, -1, 0]); for (let i = 0; i < 4; i++) WQ[i] = q[i]; }
    const K = (this.K = kitOf(type)); this.type = type; this.P = K.P; const B0 = (this.B = K.B || BODY);
    const root = (this.group = new THREE.Group()), N = (this.N = {}), g = (n, p, x, y, z) => { const o = (N[n] = new THREE.Group()); o.position.set(x, y, z); p.add(o); return o; };
    g('body', root, 0, B0.body, 0); g('chest', N.body, 0, B0.chest, 0); g('head', N.chest, 0, B0.head, 0);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1; g('sh' + i, N.chest, s * B0.shx, B0.shy, 0); g('el' + i, N['sh' + i], 0, -B0.L1, 0); g('ha' + i, N['el' + i], 0, -B0.L2, 0);
      g('hip' + i, N.body, s * B0.hipx, B0.hipy, 0); g('kn' + i, N['hip' + i], 0, -B0.T1, 0); g('ft' + i, N['kn' + i], 0, -B0.T2, 0);
    }
    const w = K.wepIn === undefined ? 0 : K.wepIn; g('wep', N['ha' + w], (w ? 1 : -1) * GRIP[0], GRIP[1], GRIP[2]); setQ(N.wep, WQ); g('off', K.offOn ? N[K.offOn] : root, 0, 0, 0);
    this.hulls = [];
    for (const b of BONES) { const o = K.bones[b]; if (!o) continue; for (const s in o) { if (s === 'hull') continue; const m = new THREE.Mesh(o[s], mat(s)); m.castShadow = true; N[b].add(m); } if (o.hull) this.hulls.push({ o: N[b], g: o.hull }); }
    this.cloth = K.cloths.map((d, i) => { const c = new Cloth(d, K.shares[i] || (K.shares[i] = {})); root.add(c.mesh); this.hulls.push({ o: root, g: c.h }); return c; }); for (const c of this.cloth) if (c.d.over) c.base = this.cloth[c.d.over.of];
    if (K.extra) K.extra(this);
    this.feet = [0, 1].map(() => ({ x: 0, y: 0, z: 0, yaw: 0, st: 0, on: true, x0: 0, y0: 0, z0: 0, yaw0: 0, pitch: 0 }));
    this.ph = 0; this.v = [0, 0]; this.sp = 0; this.at = null; this.yaw = 0; this.new = true; this.blowT = -1; this.tendT = -1; this.fl = 0; this.fls = 1; this.rd = 0; this.go = 0; this.dnT = 0; this.lie = 0; this.y = 0.93; this.t = Math.random() * 9; this.restT = 0; this.look = [0, 0]; this.bi = 0;
  }
  // a blow: it lands MF.HIT[type] seconds after its beginning (t0: begun that much later in its course)
  Figure.prototype.blow = function (t0) { this.cut(); this.blowT = Math.max(0, t0 || 0); this.tendT = -1; this.bi++; };
  // whatever the arms are at is let go of: from where they are, back to how it stands
  Figure.prototype.cut = function () { if (this.pz && (this.blowT >= 0 || this.tendT >= 0)) { this.cutP = this.pz; this.cutK = 1; } this.blowT = this.tendT = -1; };
  // its own shapes (what moves: cloth, a string) let go of with it; the type's stay
  Figure.prototype.dispose = function () { this.group.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); for (const h of this.hulls) if (!h.g.userData.shared) h.g.dispose(); };
  Figure.prototype.tend = function () { if (this.blowT < 0 || this.blowT > (MF.HIT[this.type] || 0) + 0.15) { this.cut(); this.tendT = 0; } };
  Figure.prototype.flinch = function (s) { this.fl = 1; this.fls = s || (Math.random() < 0.5 ? -1 : 1); };
  Figure.prototype.rest = function (t) { this.restT = t; };
  // where the ground is under a foot: G.world's floor there, if it is no more than a high step off the one it stands on
  const groundAt = (x, y, z) => { const w = G.world; if (!w || !w.groundAt) return y; const g = w.groundAt(V3(x, y + 0.5, z), 0.06, 1.1); return g > -Infinity && Math.abs(g - y) < 0.5 ? g : y; };
  // the feet: where each stands, set down and lifted by the way the body goes (never dragged along the ground)
  Figure.prototype.legs = function (dt, o, f0, f1) {
    const F = this.feet, ground = this.K.flat ? (a, b) => b : groundAt, sp = this.sp, x = o.pos.x, y = o.pos.y, z = o.pos.z, sn = Math.sin(o.yaw), cs = Math.cos(o.yaw), W = (q) => [x + q[0] * cs + q[1] * sn, z - q[0] * sn + q[1] * cs];
    const walk = sp > 0.6, run = U.clamp((sp - 1.6) / 4, 0, 1), be = 0.62 - 0.3 * run, SL = U.clamp(0.62 + 0.36 * sp, 0.8, 3.1);
    this.be = be; this.run = run;
    if (walk) {
      if (!this.was) { this.ph = F[0].z0 = 0; const d = [this.v[0] / sp, this.v[1] / sp], a = (F[0].x - x) * d[0] + (F[0].z - z) * d[1], b = (F[1].x - x) * d[0] + (F[1].z - z) * d[1]; this.ph = a > b ? be * 0.75 : 0.5 + be * 0.75; for (let i = 0; i < 2; i++) F[i].on = true; } // (off from the foot that is behind)
      this.ph += sp * dt / SL;
      for (let i = 0; i < 2; i++) {
        const q = F[i], p = this.ph + i * 0.5 - Math.floor(this.ph + i * 0.5), side = [(i ? 1 : -1) * (0.1 - 0.035 * run), 0], b = W(side), dx = this.v[0] / sp, dz = this.v[1] / sp;
        const reachOn = (1 - p) * SL + be * SL * 0.46, tx = b[0] + dx * reachOn, tz = b[1] + dz * reachOn;
        if (p < be) { if (!q.on) { q.on = true; q.x = b[0] + dx * (be * 0.46 - p) * SL; q.z = b[1] + dz * (be * 0.46 - p) * SL; q.y = ground(q.x, y, q.z); q.yaw = o.yaw + side[0] * -0.4; q.st = 0; q.lift = 0; } continue; }
        if (q.on) { q.on = false; q.x0 = q.x; q.y0 = q.y; q.z0 = q.z; q.yaw0 = q.yaw; q.p0 = q.pitch; }
        const s = (p - be) / (1 - be), e = s * s * (3 - 2 * s) * 0.6 + s * 0.4; q.x = q.x0 + (tx - q.x0) * e; q.z = q.z0 + (tz - q.z0) * e; q.yaw = q.yaw0 + U.wrapAngle(o.yaw - q.yaw0) * e;
        q.gy = s > 0.45 || q.gy === undefined ? ground(tx, y, tz) : q.y0; q.y = q.y0 + (Math.max(q.gy, s < 0.45 ? q.y0 : -1e9) - q.y0) * ss(0.1, 0.9, s); q.lift = (0.1 + 0.16 * run) * Math.pow(Math.sin(PI * Math.pow(s, 0.8)), 1.2); q.st = s;
      }
    } else {
      for (let i = 0; i < 2; i++) {
        const q = F[i], f = i ? f1 : f0, w = W(f), yw = o.yaw + f[2], off = hyp(w[0] - q.x, w[1] - q.z), tw = Math.abs(U.wrapAngle(yw - q.yaw));
        if (q.on) { if ((off > 0.09 || tw > 0.4 || (off > 0.03 && this.still > 0.7)) && F[1 - i].on) { q.on = false; q.st = 0; q.x0 = q.x; q.y0 = q.y; q.z0 = q.z; q.yaw0 = q.yaw; q.dur = off > 0.25 || this.blowT >= 0 ? 0.17 : 0.27; } else { q.lift = 0; continue; } }
        else if (this.was) { q.x0 = q.x; q.y0 = q.y + (q.lift || 0); q.z0 = q.z; q.yaw0 = q.yaw; q.st = 0; q.dur = 0.2; }
        q.st = Math.min(1, q.st + dt / (q.dur || 0.25)); const s = q.st, e = s * s * (3 - 2 * s);
        q.x = q.x0 + (w[0] - q.x0) * e; q.z = q.z0 + (w[1] - q.z0) * e; q.yaw = q.yaw0 + U.wrapAngle(yw - q.yaw0) * e; q.gy = ground(w[0], y, w[1]); q.y = q.y0 + (q.gy - q.y0) * e; q.lift = 0.075 * Math.sin(PI * s);
        if (s >= 1) { q.on = true; q.lift = 0; q.y = q.gy; }
      }
    }
    this.was = walk;
  };
  Figure.prototype.step = function (dt, o) {
    const N = this.N, P = this.P, K = this.K, B0 = this.B, root = this.group, H = MF.HIT[this.type] || 0; this.t += dt;
    // ---- how it goes: read off where it has been put (its owner's and everyone else's figure alike)
    const at = this.at || (this.at = [o.pos.x, o.pos.y, o.pos.z]), mx = o.pos.x - at[0], mz = o.pos.z - at[2], jump = this.new || hyp(mx, mz) > 1.2 || Math.abs(o.pos.y - at[1]) > 1.5;
    if (jump) { this.v = [0, 0]; for (let i = 0; i < 2; i++) { const f = i ? P.idle.f1 : P.idle.f0, q = this.feet[i]; q.x = o.pos.x + f[0] * Math.cos(o.yaw) + f[1] * Math.sin(o.yaw); q.z = o.pos.z - f[0] * Math.sin(o.yaw) + f[1] * Math.cos(o.yaw); q.y = o.pos.y; q.yaw = o.yaw + f[2]; q.on = true; q.lift = 0; } for (const c of this.cloth) c.fresh = true; this.new = false; this.was = false; }
    else if (dt > 0) { const e = Math.min(1, dt * 14); this.v[0] += (mx / dt - this.v[0]) * e; this.v[1] += (mz / dt - this.v[1]) * e; }
    this.at = [o.pos.x, o.pos.y, o.pos.z]; const sp = (this.sp = Math.min(9, hyp(this.v[0], this.v[1]))); this.still = sp < 0.3 ? (this.still || 0) + dt : 0;
    root.position.set(o.pos.x, o.pos.y, o.pos.z); root.rotation.set(0, o.yaw, 0);
    const sn = Math.sin(o.yaw), cs = Math.cos(o.yaw), loc = (x, y, z) => { const a = x - o.pos.x, b = z - o.pos.z; return [a * cs - b * sn, y - o.pos.y, a * sn + b * cs]; };
    // ---- what it is doing: standing about, ready before a foe, going; over that a blow, a wound tended, a knock
    const dn = o.dn || 0, down = dn > 0;
    this.rd = U.damp(this.rd, o.foe ? 1 : 0, o.foe ? 9 : 3, dt); this.go = U.damp(this.go, U.clamp((sp - 0.5) / 3, 0, 1), 10, dt); if (this.restT > 0) this.restT -= dt;
    const rest = P.rest ? ss(0, 0.4, this.restT) * (1 - this.rd) : 0;
    let p = blend(blend(P.idle, P.rest || P.idle, rest), P.ready, ss(0, 1, this.rd)); p = blend(p, P.run, ss(0, 1, this.go));
    if (K.mind) p = K.mind(this, p, o, dt) || p; // (what the hands and the back are at, of a keeper: keepfigs.js)
    const st = p; let blow = false;
    if (this.blowT >= 0) { const T = P.blow[this.bi % P.blow.length]; this.blowT += dt; if (this.blowT >= T[T.length - 1][0]) this.blowT = -1; else { p = along2(T, this.blowT, p); blow = true; } }
    if (this.tendT >= 0) { const T = P.tend; this.tendT += dt; if (!T || this.tendT >= T[T.length - 1][0]) this.tendT = -1; else { p = along2(T, this.tendT, p); blow = true; } }
    if (this.cutK > 0) { this.cutK = Math.max(0, this.cutK - dt * 7); if (this.cutK > 0) p = blend(p, this.cutP, ss(0, 1, this.cutK)); }
    p = Object.assign({}, p);
    if (o.foe && p.aim > 0) { // (what is aimed is aimed at its height too)
      const f = loc(o.foe.x, o.foe.y, o.foe.z), e = U.clamp(Math.atan2(f[1] - 1.5, Math.max(0.8, hyp(f[0], f[2]))), -0.8, 0.8) * p.aim, c1 = Math.cos(e), s1 = Math.sin(e), up = (v) => [v[0], v[1] * c1 + v[2] * s1, v[2] * c1 - v[1] * s1];
      for (const n of ['R', 'L', 'RD', 'LD', 'RK', 'LK']) p[n] = up(p[n]); p.b -= e * 0.12; p.c -= e * 0.2;
    }
    // ---- its fall, how it lies, and getting up again in the last second of it
    if (down || this.lie > 0) {
      if (down && !(this.lie > 0)) { this.dnT = 0; this.blowT = this.tendT = -1; }
      this.dnT += dt; const up = down ? U.clamp((1.1 - dn) / 1.1, 0, 1) : 1; this.up = up > 0 ? Math.max(this.up || 0, up) : 0;
      const L = P.fall || FALL, W2 = P.rise || RISE; p = Object.assign({}, this.up > 0 ? along2(W2, this.up, st) : along2(L, Math.min(this.dnT, L[L.length - 1][0]), st));
      this.lie = down ? 1 : 0; if (!down) this.up = 0;
    }
    const lie = down ? ss(0.3, 0.9, this.dnT) * (1 - ss(0, 0.6, this.up || 0)) : 0;
    this.legs(dt, o, p.f0, p.f1);
    // ---- breath, the swing of a stride, a knock taken
    const go = this.go * (1 - lie), sw = Math.cos(this.ph * PI * 2), br = Math.sin(this.t * 1.7), run = this.run || 0;
    this.fl = Math.max(0, this.fl - dt * 3.2); const fk = this.fl * this.fl * (down ? 0 : 1);
    let y = p.y + br * 0.004 * (1 - go) - (0.012 + 0.03 * run) * go * Math.cos(4 * PI * (this.ph - (this.be || 0.5) / 2));
    const b = p.b - 0.13 * fk, bt = p.bt + 0.13 * go * sw, tb = b + p.c - 0.2 * fk + 0.012 * br, tt = p.bt + p.t - (blow ? 0.04 : 0.12) * go * sw + 0.22 * fk * this.fls;
    const qb = QM.eul(b, bt, p.br), qc = QM.eul(tb, tt, p.br + p.cr);
    // ---- the feet in the figure's own space; the hips no higher than the legs reach, the heel up behind
    const Lm = B0.T1 + B0.T2 - 0.012, A = []; let need = 0;
    for (let i = 0; i < 2; i++) { const q = this.feet[i], a = loc(q.x, q.y, q.z); a[1] += q.lift || 0; A.push({ g: a, yaw: U.wrapAngle(q.yaw - o.yaw), on: q.on, s: q.st, q }); }
    const hipAt = (i, y0) => add([p.px, y0, p.pz], QM.rot(qb, [(i ? 1 : -1) * B0.hipx, B0.hipy, 0]));
    const ankle = (a, th) => { const s0 = Math.sin(th), c0 = Math.cos(th), h = B0.sole, pv = th > 0 ? 0.105 : -0.05, z = pv + (-pv) * c0 + h * s0, u = -(-pv) * s0 * 1 + h * c0; return [a.g[0] + Math.sin(a.yaw) * z, a.g[1] + u, a.g[2] + Math.cos(a.yaw) * z]; };
    for (let i = 0; i < 2; i++) {
      const a = A[i], h = hipAt(i, y); let th = a.on ? 0 : (this.was ? (1.0 * run + 0.35) * (1 - ss(0, 0.55, a.s)) - 0.22 * ss(0.6, 1, a.s) : 0.25 * Math.sin(PI * a.s));
      if (a.on && this.was && A[i].g[2] > 0.12) th = -0.2 * ss(0.12, 0.4, A[i].g[2]);
      let k = ankle(a, th), d = hyp(k[0] - h[0], k[1] - h[1], k[2] - h[2]);
      if (d > Lm) { for (let j = 1; j <= 7 && d > Lm; j++) { th = Math.max(0, th) + 0.14; k = ankle(a, th); d = hyp(k[0] - h[0], k[1] - h[1], k[2] - h[2]); } }
      if (d > Lm) { const hz = hyp(k[0] - h[0], k[2] - h[2]), m = Math.sqrt(Math.max(0.01, Lm * Lm - hz * hz)); need = Math.max(need, h[1] - k[1] - m); }
      a.th = a.q.pitch = U.damp(a.q.pitch || 0, th, 30, dt); a.k = ankle(a, a.th);
    }
    this.sink = U.damp(this.sink || 0, Math.min(0.3, need), need > (this.sink || 0) ? 40 : 10, dt); y -= this.sink;
    const O = [p.px, y, p.pz], Oc = add(O, QM.rot(qb, [0, B0.chest, 0])), SC = add(Oc, QM.rot(qc, [0, B0.scy || B0.shy, 0]));
    N.body.position.set(O[0], O[1], O[2]); setQ(N.body, qb); setQ(N.chest, QM.mul(QM.inv(qb), qc));
    this.O = O; this.qb = qb; this.Oc = Oc; this.qc = qc;
    const caps = [];
    for (let i = 0; i < 2; i++) {
      const a = A[i], h = hipAt(i, y), ky = a.yaw * 0.7 + bt * 0.3, r = reach(h, a.k, B0.T1, B0.T2, nrm([Math.sin(ky) + (i ? 0.1 : -0.1), 0.15 + lie * 0.9, Math.cos(ky)]), 1), qh = r.q, qk = QM.mul(qh, QM.eul(r.x, 0, 0));
      setQ(N['hip' + i], QM.mul(QM.inv(qb), qh)); N['kn' + i].rotation.set(r.x, 0, 0); setQ(N['ft' + i], QM.mul(QM.inv(qk), QM.mul(QM.eul(0, a.yaw, 0), QM.eul(a.th, 0, 0))));
      a.h = h; a.kn = r.E; a.far = r.far; caps.push([h, r.E, 0.124, 0.11], [r.E, add(r.E, sc(r.f, B0.T2)), 0.106, 0.084]);
    }
    this.dbg = A;
    // ---- the head: toward the foe, or a glance about
    { let hy = p.hy, hp = p.hp; if (o.foe && !down) { const f = loc(o.foe.x, o.foe.y, o.foe.z), a = Math.atan2(f[0], f[2]), e = -Math.atan2(f[1] - SC[1] - 0.12, hyp(f[0], f[2]) || 1); hy = U.clamp(a, -1.35, 1.35); hp = U.clamp(e, -0.6, 0.6) + (this.nod || 0); } else if (!down && !K.still) { hy += 0.35 * ss(0.2, 0.9, Math.sin(this.t * 0.43)) - 0.35 * ss(0.2, 0.9, -Math.sin(this.t * 0.37 + 1)); }
      const k = dt * 9; this.look[0] += U.clamp(hy - this.look[0], -k, k); this.look[1] += U.clamp(hp - this.look[1], -k, k);
      const w = 1 - lie, dy = U.clamp(this.look[0] - tt, -1.25, 1.25), q = QM.mul(QM.eul(0, tt + dy, 0), QM.eul(this.look[1] + 0.12 * fk, 0, 0)), qh = lie > 0.99 ? QM.mul(qc, QM.eul(p.hp, 0.35, 0)) : lie > 0 ? slerp(QM.mul(qc, QM.eul(p.hp, 0.35, 0)), q, w) : q;
      setQ(N.head, QM.mul(QM.inv(qc), qh)); this.qh = qh; }
    // ---- the hands
    const swing = (i) => { const s = i ? 1 : -1, k = go * p[i ? 'lf' : 'rf'] * (0.35 + 0.65 * run); return [s * -0.03 * k * sw * s, 0.05 * k * Math.abs(sw), s * 0.2 * k * sw]; };
    const G0 = add(SC, add(p.R, swing(0))), G1 = add(SC, add(p.L, swing(1))); G0[1] += 0.004 * br; G1[1] += 0.004 * br; if (K.grab) K.grab(this, p, G0, G1); // (hands that are on something its chest carries)
    const floor = 0.05; if (lie > 0) { G0[1] = Math.max(G0[1], floor); G1[1] = Math.max(G1[1], floor); }
    let D0 = nrm(p.RD); if (lie > 0 && K.len) D0 = nrm([D0[0], Math.max(D0[1], (0.03 - G0[1]) / K.len), D0[2]]);
    const arm = (i, Gp, D, kn, kw, free, pole) => {
      const s = i ? 1 : -1, Sh = add(Oc, QM.rot(qc, [s * B0.shx, B0.shy, 0])), gp = [i ? GRIP[0] : -GRIP[0], GRIP[1], GRIP[2]];
      const el0 = add(Sh, sc(nrm(add(sc(nrm(sub(Gp, Sh)), 0.6), sc(pole, 0.6))), B0.L1));
      let f = nrm(sub(Gp, el0)), r = null, qh = null;
      for (let j = 0; j < 2; j++) {
        let kv = f; if (kw > 0) kv = nrm(add(sc(f, 1 - kw), sc(nrm(kn), kw)));
        let yv = sub(kv, sc(D, dot(kv, D))); yv = hyp(yv[0], yv[1], yv[2]) > 0.02 ? nrm(yv) : nrm(cross(D, [s, 0, 0])); const Y = sc(yv, -1); qh = QM.basis(cross(Y, D), Y, D);
        const wr = sub(Gp, sc(QM.rot(qh, gp), 1 - free)); r = reach(Sh, wr, B0.L1, B0.L2, pole, -1); f = r.f; this['wr' + i] = wr;
      }
      const qe = QM.mul(r.q, QM.eul(r.x, 0, 0)), loose = QM.mul(qe, QM.eul(0.12, 0, 0)), q = free >= 1 ? loose : free > 0 ? slerp(qh, loose, free) : qh;
      setQ(N['sh' + i], QM.mul(QM.inv(qc), r.q)); N['el' + i].rotation.set(r.x, 0, 0); setQ(N['ha' + i], QM.mul(QM.inv(qe), q));
      const W3 = add(r.E, sc(r.f, B0.L2)); return { E: r.E, W: W3, q, qe, far: r.far, S: Sh, G: add(W3, QM.rot(q, gp)) };
    };
    let a0, a1; if (K.follow) { a1 = arm(1, G1, nrm(p.LD), p.LK, p.lk, p.lf, p.le); a0 = arm(0, K.follow(this, p, a1, G0, D0), D0, p.RK, p.rk, p.rf, p.re); } else {
    a0 = arm(0, G0, D0, p.RK, p.rk, p.rf, p.re);
    let Gl = G1, Dl = nrm(p.LD), lf = p.lf; if (p.on > 0) { const wd = QM.rot(QM.mul(a0.q, WQ), [0, 1, 0]), T = add(a0.G, sc(wd, p.o)); Gl = add(sc(G1, 1 - p.on), sc(T, p.on)); Dl = nrm(add(sc(Dl, 1 - p.on), sc(wd, p.on))); lf = p.lf * (1 - p.on); }
    a1 = arm(1, Gl, Dl, p.LK, p.lk, lf, p.le); }
    this.arms = [a0, a1]; this.pz = p;
    if (K.hold) K.hold(this, p, o, dt, a0, a1);
    // ---- what hangs
    { const wx = this.v[0] * cs - this.v[1] * sn, wz = this.v[0] * sn + this.v[1] * cs, gs = 0.014 * Math.sin(this.t * 1.3) + 0.01 * Math.sin(this.t * 3.1), w = [-wx * 0.055 + gs, U.clamp(sp * 0.012, 0, 0.1), -wz * 0.055 + 0.01];
      for (const c of this.cloth) { if (c.d.bone === 'head') { c.step(Math.min(dt, 0.05), add(Oc, QM.rot(qc, [0, B0.head, 0])), this.qh, c.d.caps ? c.d.caps(this) : [], w); continue; } const bd = c.d.bone === 'chest', cp = c.d.caps ? caps.concat(c.d.caps(this)) : caps; c.step(Math.min(dt, 0.05), bd ? Oc : O, bd ? qc : qb, cp, w); } }
    if (K.after) K.after(this, p, o, dt);
  };
  function slerp(a, b, t) { let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = c < 0 ? -1 : 1; c = Math.min(1, c * s); const h = Math.acos(c), n = Math.sin(h), x = n < 1e-4 ? 1 - t : Math.sin((1 - t) * h) / n, y = (n < 1e-4 ? t : Math.sin(t * h) / n) * s, q = [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y, a[3] * x + b[3] * y], l = hyp(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }
  // where a point of the weapon is in the world (the tip, unless one is named)
  Figure.prototype.tip = function (out, at) { this.group.updateMatrixWorld(true); const t = at || this.K.tip; out.set(t[0], t[1], t[2]); return this.N.wep.localToWorld(out); };
  // down on its back: the knees go, it sits down hard and falls back; and up again by way of sitting and a crouch
  const D1 = pose({ y: 0.66, pz: -0.04, b: 0.3, c: 0.45, hp: 0.5, R: [-0.3, -0.5, 0.12], L: [0.3, -0.48, 0.12] }), D2 = pose({ y: 0.24, pz: -0.26, b: -0.15, c: 0.5, hp: 0.5, R: [-0.4, -0.42, -0.02], L: [0.38, -0.44, 0.0] });
  const D3 = pose({ y: 0.15, pz: -0.36, b: -0.8, c: 0.3, hp: 0.2, R: [-0.44, -0.36, 0.1], L: [0.4, -0.3, 0.12], re: [-0.9, 0.2, 0], le: [0.9, 0.2, 0], f0: [-0.15, 0.3, -0.4], f1: [0.17, 0.12, 0.3] });
  const D4 = pose({ y: 0.135, pz: -0.38, b: -1.42, c: -0.05, t: 0.0, hp: 0.05, R: [-0.46, -0.1, 0.2], L: [0.36, -0.06, 0.32], RD: [-0.45, 0, 0.9], LD: [0.3, 0, 0.9], re: [-0.9, 0.2, 0], le: [0.9, 0.3, 0], f0: [-0.17, 0.36, -0.6], f1: [0.19, 0.12, 0.35] });
  const FALL = [[0, null], [0.22, D1, 1], [0.5, D2, 1], [0.74, D3], [1.0, D4, 1]];
  const D5 = pose({ y: 0.5, pz: -0.1, b: 0.5, c: 0.35, hp: 0, R: [-0.3, -0.42, 0.25], L: [0.28, -0.42, 0.3] });
  // (what is held in the way it is held lying down: `o` for the poses on the ground)
  const downWith = (o) => { const m = (T) => T.map(([t, p, e]) => [t, p && pose(o, p), e]); return { fall: m(FALL), rise: m(RISE) }; };
  const RISE = [[0, D4], [0.4, D3], [0.6, D2], [0.8, D5], [1, null]];
  MF.build = function (type) { if (!TYPE[type]) type = 'sword'; return new Figure(type); };
  MF.kitOf = kitOf;
  MF.HIT = { sword: 0.24, bow: 0.42, shield: 0.3, mage: 0.42, medic: 0.26 };

  // ==== what they wear and carry ===================================================================================================
  // rings of points joined up, each face flat (blades, boards, plates)
  function loft(rings, col, o) {
    o = o || {}; const pos = [], nor = [], uv = [], n = rings[0].length, a = V3(), b = V3(), c = V3();
    const tri = (p, q, r) => { a.set(...p); b.set(...q).sub(a); c.set(...r).sub(a); b.cross(c).normalize(); for (const v of [p, q, r]) { pos.push(v[0], v[1], v[2]); nor.push(b.x, b.y, b.z); uv.push((v[0] + v[2]) * 6, v[1] * 6); } };
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < (o.open ? n - 1 : n); i++) { const i2 = (i + 1) % n, A = rings[j][i], B = rings[j][i2], C = rings[j + 1][i], D = rings[j + 1][i2]; tri(A, B, D); tri(A, D, C); }
    if (!o.open) for (const [r, f] of [[rings[0], 0], [rings[rings.length - 1], 1]]) for (let i = 1; i < n - 1; i++) f ? tri(r[0], r[i], r[i + 1]) : tri(r[0], r[i + 1], r[i]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return tone(g, col);
  }
  // steel that has been used: paler where it is ground, brown specks, dull
  const steelDye = (hex, rust) => { const c = lin(hex), r = lin(0x6a4a32); return (x, y, z) => { const n = nz2(x * 9, y * 9, z * 9), s = ss(0.15, 0.8, nz2(x * 1.6 + 3, y * 1.6, z * 1.6) + 0.35 * nz(x * 9, y * 8, z * 9)) * (rust === undefined ? 0.35 : rust), k = 1 + 0.12 * n; return mix([c[0] * k, c[1] * k, c[2] * k], r, s); }; };
  const woodDye = (hex) => { const c = lin(hex); return (x, y, z) => { const k = 1 + 0.18 * Math.sin(y * 9 + nz(x * 20, y * 3, z * 20) * 5) + 0.1 * nz(x * 60, y * 12, z * 60); return [c[0] * k, c[1] * k, c[2] * k]; }; };
  // ---- heads. P: the face's measures (avatar.js faceB), kept for a few shapes and coloured for each man
  const FACES = {
    a: { cw: 0.084, ck: 1.0, jaw: 1.02, jw: 0.0185, chin: 1.06, br: 1.08, nl: 1.0, nw: 0.94, wing: 0.86, lp: 0.78, hol: 0.35, op: 0.0022, ol: 0.0034, sock: 0.9, iris: 0.86 },
    b: { cw: 0.081, ck: 1.02, jaw: 0.95, jw: 0.0165, chin: 0.92, br: 0.92, nl: 1.02, nw: 0.86, wing: 0.8, lp: 0.86, hol: 0.2, op: 0.0028, ol: 0.0036, sock: 0.9, iris: 0.86 },
  };
  // the lids: thin shells over the eyes, their edges dark with lashes. sk: the skin's colour
  function lids(K, P, sk) {
    const AB = G.avatar.B;
    for (const e of [-1, 1]) for (const up of [1, 0]) {
      const E = AB.EYB, r = E.r + 0.0014, f = (u, v) => { const q = (up ? u : 1 - u) * 2 - 1, az = q * 1.32 * e * (e > 0 ? 1 : 1), k = Math.sin(az) * r * e, ln = up ? P.op - 22 * k * k : -P.ol + 18 * k * k + 0.08 * k, e0 = Math.asin(U.clamp(ln / r, -0.95, 0.95)), e1 = up ? 1.25 : -1.2, el = up ? e1 + (e0 - e1) * v : e1 + (e0 - e1) * v, w = Math.asin(U.clamp(Math.sin(az), -1, 1)); return [e * E.x + Math.sin(w) * Math.cos(el) * r, E.y + Math.sin(el) * r, E.z + Math.cos(w) * Math.cos(el) * r]; };
      const g = G.avatar.KC.sheet(f, { nu: 10, nv: 4, th: 0.0011, rim: 0, col: (u, v) => (v > 0.88 && up ? sc(sk, 0.16) : up ? [sk[0] * (0.62 - 0.26 * v), sk[1] * (0.56 - 0.26 * v), sk[2] * (0.55 - 0.26 * v)] : sc(sk, 0.7 - 0.12 * v)) }), N = g.attributes.normal, Q = g.attributes.position; // (its outside away from the eye, whichever way the rows ran)
      let s1 = 0; for (let i = 0; i < 20; i++) s1 += (Q.getX(i) - e * E.x) * N.getX(i) + (Q.getY(i) - E.y) * N.getY(i) + (Q.getZ(i) - E.z) * N.getZ(i); if (s1 < 0) { for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }
      K.on('head', 'skin', g);
    }
  }
  const FC = {};
  // o: { f (which face), skin, beard (0..1 stubble or more), bh its hair, brow, iris, lift, keep(x, y, z), marks(x, y, z, c) }
  function head(K, o) {
    const AB = G.avatar.B, P = FACES[o.f], F = FC[o.f] || (FC[o.f] = (() => { const fn = AB.faceFnB(Object.assign({}, P, { op: 0.009, ol: 0.009 })); return { fn, g: carve(fn, [-0.112, -0.075, -0.075], [0.112, 0.225, 0.145], 0.0066, WHITE, { ao: 0.5, drop: (x, y, z) => z < -0.05 || y < -0.06 }) }; })()), sk = lin(o.skin), hr = lin(o.hair), bd = lin(o.bh || o.hair);
    const g0 = tint(o.keep ? AB.filterB(F.g, o.keep) : F.g, (x, y, z) => {
      const ax = Math.abs(x), n = nz2(x * 9, y * 9, z * 9); let c = sc(sk, 0.93 + n * 0.08);
      const red = Math.max(Math.exp(-((x / 0.014) ** 2) - (((y - 0.088) / 0.016) ** 2)), 0.8 * Math.exp(-(((ax - 0.05) / 0.02) ** 2) - (((y - 0.098) / 0.016) ** 2)), 0.7 * Math.exp(-(((ax - 0.098) / 0.012) ** 2) - (((y - 0.112) / 0.03) ** 2)));
      c = mix(c, [c[0] * 1.07, c[1] * 0.87, c[2] * 0.82], red * 0.6);
      const lip = Math.exp(-((x / 0.02) ** 2) - (((y - 0.054) / 0.008) ** 2)) * ss(0.085, 0.095, z), top = 0.072 + 0.45 * Math.max(0, ax - 0.03);
      if (o.beard) c = mix(c, bd, o.beard * ss(top + 0.007, top - 0.009, y) * ss(-0.03, 0.01, z) * ss(-0.03, 0.0, y) * (1 - lip) * (0.78 + 0.3 * nz(x * 60, y * 60, z * 60)));
      c = mix(c, [c[0] * 0.86, c[1] * 0.68, c[2] * 0.66], lip * 0.75);
      if (o.age) for (const yy of [0.166, 0.176]) c = sc(c, 1 - 0.16 * o.age * Math.exp(-(((y - yy - 0.004 * Math.cos(x * 40)) / 0.0018) ** 2)) * ss(0.05, 0.03, ax));
      c = mix(c, sc(lin(0x4a4038), 1), 0.16 * ss(0.1, 0.6, n) + 0.12 * ss(0.05, 0.0, y));
      return o.marks ? o.marks(x, y, z, c) : c;
    });
    K.on('head', 'skin', g0, AB.eyesB(o.iris, P, o.skin).clone());
    lids(K, P, sk);
    let br = null; AB.browsB({ V3, dm: (g, q) => { br = q; }, plain() {} }, null, F.fn, 0, o.lift, o.tilt || 0.0004); if (br) K.on('head', 'skin', tone(br.clone(), sc(o.brow ? lin(o.brow) : hr, 1)));
    return F.fn;
  }
  // hair: a shell over the scalp, fn(x, y, z) its outside
  const hair = (K, face, fn, lo, hi, hex, gray) => K.on('head', 'skin', carve(fn, lo, hi, 0.0086, (x, y, z) => { const s = Math.sin(Math.atan2(x, z + 0.02) * 46 + nz(x * 20, y * 20, z * 20) * 3), c = sc(lin(hex), 0.9 + 0.22 * s + 0.2 * nz(x * 30, y * 30, z * 30)); return gray ? mix(c, lin(0x8e8a84), gray * (0.5 + 0.5 * nz2(x * 22, y * 22, z * 22))) : c; }, { ao: 0.5, drop: (x, y, z) => face(x, y, z) < -0.006 }));
  // the strip of cloth all of them wear: twice round the upper arm, knotted on its outer side, two ends hanging
  function armCloth(K, g) {
    const s = S(), r = 0.052 + g, fn = (x, y, z) => { const a = Math.atan2(x, z); let d = s.smax(upperArm(s, x, y, z, g + 0.007 + 0.0022 * Math.sin((y + 0.012 * Math.sin(a)) * 330)), Math.abs(y + 0.155 - 0.01 * Math.sin(a + 0.6)) - 0.032, 0.006);
      d = s.smin(d, s.ell(x, y, z, r + 0.014, -0.158, 0.012, 0.013, 0.016, 0.016), 0.006); d = s.smin(d, s.cone(x, y, z, r + 0.016, -0.165, 0.014, r + 0.022, -0.245, 0.034, 0.008, 0.0125), 0.004); return s.smin(d, s.cone(x, y, z, r + 0.016, -0.165, 0.008, r + 0.018, -0.225, -0.018, 0.008, 0.012), 0.004); };
    const c = dye(TEAL, { wear: 0.22 }); K.on('sh0', 'cloth', mirror(tint(same('strip' + g, () => carve(fn, [-r - 0.03, -0.27, -r - 0.03], [r + 0.05, -0.105, r + 0.05], 0.0092, WHITE, { ao: 0.7, uv: 9 })), c)));
  }
  // trousers, boots, sleeves and gloves in the colours given; what a type's own pieces go over
  function limbs(K, o) {
    const s = S(), tr = dye(o.legs, { wear: 0.13, dirt: 0.65, low: -0.42, s: 2 }), tk = dye(o.legs, { wear: 0.13, dirt: 0.75, low: -0.02, s: 2 }), bt = dye(o.boots, { wear: 0.2, dirt: 0.55, low: -0.08, s: 5 }), bf = dye(o.boots, { wear: 0.24, dirt: 0.8, low: -0.02, s: 5 }), g = 0.006, top = -0.11;
    K.both('hip', 'cloth', tint(same('thigh', () => carve((x, y, z) => thigh(s, x, y, z, g) + 0.0024 * Math.sin(y * 70 + x * 30 + 2 * Math.sin(z * 30)) * ss(-0.1, -0.4, y), [-0.13, -0.5, -0.13], [0.13, 0.13, 0.13], 0.0155, WHITE, { drop: (x, y, z) => y > 0.075 })), o.over ? ((c) => (x, y, z, a, b) => (y > o.over[1] ? c(x, y, z, a, b) : tr(x, y, z, a, b)))(dye(o.over[0], { wear: 0.2 })) : tr)); // (high up it has the colour of the skirt over it)
    K.both('kn', 'cloth', tint(same('shin', () => carve((x, y, z) => shin(s, x, y, z, g + 0.004 * ss(top - 0.02, top + 0.03, y)) + 0.0022 * Math.sin(y * 95 + z * 24 + 2 * Math.sin(x * 40)) * ss(top - 0.02, top + 0.05, y) * ss(0.02, -0.03, y), [-0.1, top - 0.05, -0.11], [0.1, 0.08, 0.1], 0.0145, WHITE, { drop: (x, y, z) => y < top - 0.035 })), tk));
    // the boot's leg: creased at the ankle, its top turned over, a strap across
    const f3 = (x, y, z) => { let d = Math.max(shin(s, x, y, z, 0.013) - 0.0025 * Math.sin(y * 120 + z * 30) * ss(-0.24, -0.34, y), y - top); d = s.smin(d, Math.max(shin(s, x, y, z, 0.021), Math.abs(y - top + 0.022) - 0.022), 0.006); return s.smin(d, s.cone(x, y, z, 0, -0.3, 0, 0, -0.42, -0.004, 0.047, 0.05), 0.02); };
    K.both('kn', 'hide', tint(same('leg', () => carve(f3, [-0.1, -0.44, -0.11], [0.1, top + 0.03, 0.1], 0.0145, WHITE, { drop: (x, y, z) => y < -0.415 })), bt), tint(same('legS', () => strap(f3, ring(0.09, -0.3, 10), 0.02, 0.004, WHITE, { shut: true, n: 18 })), dye(o.strap || 0x4a3626)));
    { const q = same('legB', () => { const p = onto(f3, V3(0.09, -0.3, 0.02)); return buckle(p.p, p.n, V3(0, 0, 1), 0.026, 0.022); }); K.both('kn', 'hide', q.clone()); }
    const soleC = lin(0x2a2018); K.both('ft', 'hide', tint(same('foot', () => carve((x, y, z) => bootD(s, x, y, z), [-0.07, -0.09, -0.11], [0.07, 0.08, 0.19], 0.012, WHITE, { uv: 7 })), (x, y, z, a, b) => (y < -0.056 ? sc(soleC, 1 + 0.2 * nz(x * 30, y * 30, z * 30)) : bf(x, y, z, a, b))));
    if (o.sleeve !== undefined) {
      const sl = dye(o.sleeve, { wear: 0.14, s: 3 }), sg = o.sleeveG || 0.008, fw = o.foldK || 0.0032, key = sg + ':' + fw, fu = (x, y, z) => upperArm(s, x, y, z, sg) + fw * Math.sin(y * 62 + 2.2 * Math.sin(Math.atan2(x, z) + y * 12)) * ss(-0.08, -0.26, y), fl = (x, y, z) => foreArm(s, x, y, z, sg) + fw * Math.sin(y * 74 + 2 * Math.sin(Math.atan2(x, z))) * ss(-0.16, -0.02, y);
      K.both('sh', o.slS || 'cloth', tint(same('up' + key, () => carve(fu, [-0.11, -0.36, -0.11], [0.11, 0.1, 0.11], 0.0135, WHITE, {})), sl)); if (!o.bare) K.both('el', o.slS || 'cloth', tint(same('lo' + key, () => carve(fl, [-0.09, -0.3, -0.09], [0.09, 0.07, 0.09], 0.0125, WHITE, { drop: (x, y, z) => y < -0.275 })), sl));
    }
    for (const i of [0, 1]) { const h = tint(handG(!!(o.open && o.open[i]), !o.noCuff), dye(o.glove, { wear: 0.22, s: 7 })); K.on('ha' + i, o.gS || 'hide', i ? h : mirror(h)); }
  }
  // points on a ring round the y axis
  const ring = (r, y, n, tilt) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * PI * 2; return [Math.sin(a) * r, y + (tilt || 0) * Math.cos(a), Math.cos(a) * r]; });
  const oval = (rx, rz, y, n, a0, a1) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [Math.sin(a) * rx, y, Math.cos(a) * rz]; });

  // where a skirt is sewn on: the line a belt laid at the height y takes round a shape (as a function of the angle)
  function hug(fn, y) { const L = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * PI * 2; L.push(onto(fn, V3(Math.sin(a) * 0.2, y - 0.008 * Math.cos(a), Math.cos(a) * 0.2)).p); } return (a) => { const t = (((a / (PI * 2)) % 1 + 1) % 1) * 48, i = Math.min(47, Math.floor(t)), q = L[i].clone().lerp(L[i + 1], t - i); return [q.x, q.y, q.z]; }; }
  // what hangs at the hip by its upper end (`off`, along its -y): it lies back when its wearer goes down, never through the ground
  function hung(f, at, way, len) {
    const P = add(f.O, QM.rot(f.qb, at)); let d = nrm(add(sc(QM.rot(f.qb, way), 0.75), sc(way, 0.25))); d[1] = Math.max(d[1], (0.035 - P[1]) / len); d = nrm(d);
    const Y = sc(d, -1), X = nrm(cross(Y, QM.rot(f.qb, [0, 0, 1]))), Z = cross(X, Y); f.N.off.position.set(P[0], Math.max(0.03, P[1]), P[2]); setQ(f.N.off, QM.basis(X, Y, Z));
  }

  // ---- the swordsman: a jacket of thick hide laced up one side, a steel pauldron on the left shoulder alone, a long sword that has
  // been ground many times
  TYPE.sword = (K) => {
    K.build = build({});
    const s = S(), JK = 0x8a6242, jk = dye(JK, { wear: 0.24, s: 1 }), g = 0.017;
    limbs(K, { legs: 0x827a6c, boots: 0x6e5038, sleeve: JK, slS: 'hide', sleeveG: 0.011, glove: 0x5a4330, over: [JK, -0.15] });
    // the jacket: a standing collar open at the throat, the right front lapped over the left, seams over the shoulders
    const lap = (y) => 0.055 + 0.03 * ss(0.3, 0.5, y), seam = (x, y, z) => 0.0035 * Math.exp(-(((Math.abs(x) - 0.135 - 0.03 * ss(0.2, 0.45, y)) / 0.006) ** 2));
    const fc = (x, y, z) => {
      let d = torso(s, x, y, z, g); if (z > 0) d -= 0.006 * ss(lap(y) + 0.004, lap(y) - 0.004, x) * ss(0, 0.05, z) * ss(-0.2, -0.1, x);
      d += seam(x, y, z) + 0.0022 * Math.sin(y * 60 + 14 * x) * ss(0.2, 0.02, y);
      const cr = hyp(x, (z + 0.004) * 0.95), col = Math.max(Math.abs(cr - 0.082 - 0.12 * Math.max(0, y - 0.52)) - 0.0075, Math.abs(y - 0.555) - 0.05 + 0.03 * ss(0.03, 0.09, z), 0.012 + 0.5 * (z - 0.075) - Math.abs(x) * 0.9);
      d = s.smin(Math.max(d, -(Math.max(cr - 0.072, 0.5 - y))), col, 0.01); return d;
    };
    K.on('chest', 'hide', carve(fc, [-0.32, -0.1, -0.19], [0.32, 0.64, 0.2], 0.0145, (x, y, z, a, b) => { const c = jk(x, y, z, a, b), e = z > 0.03 && Math.abs(x - lap(y)) < 0.008 ? 0.6 : 1, m = seam(x, y, z) > 0.0015 ? 0.7 : 1; return sc(c, e * m); }, { drop: (x, y, z) => y < -0.05 }));
    for (let i = 0; i < 5; i++) { const y = 0.06 + i * 0.082, q = onto(fc, V3(lap(y) - 0.02, y, 0.2)), st = strap(fc, [[lap(y) - 0.055, y, 0.2], [lap(y), y - 0.004, 0.2], [lap(y) + 0.04, y - 0.008, 0.2]], 0.017, 0.004, 0x4a3324, { n: 8 }); K.on('chest', 'hide', st); K.on('chest', 'steel', buckle(q.p, q.n, V3(1, 0, 0), 0.024, 0.02)); }
    // the pauldron: three lames over the point of the shoulder, each lapped over the next, riveted, held by a strap under the other arm
    const pd = steelDye(0xb4b6b8, 0.3), KC = G.avatar.KC;
    { const L = [[0.012, 0.098, 0.112, 0.112, 1.42, 0.12, 2.0], [-0.03, 0.104, 0.09, 0.106, 0.42, -0.3, 1.5], [-0.075, 0.104, 0.09, 0.1, 0.36, -0.34, 1.3]];
      L.forEach(([y0, rx, ry, rz, e0, e1, wd], k) => {
        const f = (u, v) => { const a = (u * 2 - 1) * wd, w = v + 0.1 * Math.sin(PI * v) * Math.cos(a), e = e0 + (e1 - e0 - 0.12 * Math.cos(a * 1.4)) * w, r = 1 + 0.03 * ss(0.86, 1, v); return [0.004 + rx * r * Math.cos(e) * Math.cos(a), y0 + ry * Math.sin(e), rz * r * Math.cos(e) * Math.sin(a)]; };
        K.on('sh1', 'steel', KC.sheet(f, { nu: 18, nv: k ? 6 : 10, th: 0.0042, inner: 'full', inCol: 0.3, tile: [0.25, 0.25], col: (u, v, p) => sc(pd(p.x, p.y, p.z), (v > 0.88 ? 1.22 : 1) * (1 - 0.3 * ss(0.5, 0.9, nz(p.x * 14, p.y * 14, p.z * 14)))) }));
        for (const u of [0.12, 0.88]) { const q = KC.at(f, u, 0.72); K.on('sh1', 'steel', rivet(q.p, q.n, 0.0065, 0xb09a68)); }
      }); }
    const bd = 0x4a3324, bpts = [[0.15, 0.57, 0.0], [0.145, 0.5, 0.13], [0.08, 0.38, 0.2], [0.0, 0.28, 0.2], [-0.1, 0.17, 0.2], [-0.2, 0.09, 0.06], [-0.2, 0.09, -0.06], [-0.1, 0.17, -0.2], [0.0, 0.28, -0.2], [0.08, 0.38, -0.2], [0.145, 0.5, -0.13]];
    const fc2 = (x, y, z) => torso(s, x, y, z, g + 0.006); K.on('chest', 'hide', strap(fc2, bpts, 0.03, 0.005, bd, { n: 54, lift: 0.004, shut: true })); { const q = onto(fc2, V3(-0.05, 0.225, 0.2)); K.on('chest', 'steel', buckle(q.p.addScaledVector(q.n, 0.005), q.n, V3(-1, -0.85, 0), 0.04, 0.032)); }
    // the belt, its pouch and the empty scabbard at the left hip
    const fb = (x, y, z) => hipsD(s, x, y, z, 0.024); K.on('body', 'hide', carve((x, y, z) => hipsD(s, x, y, z, 0.012), [-0.24, -0.2, -0.17], [0.24, 0.14, 0.17], 0.015, jk, { drop: (x, y, z) => y < -0.13 }), strap(fb, ring(0.2, 0.045, 14, -0.012), 0.044, 0.006, bd, { shut: true, n: 40 }));
    { const q = onto(fb, V3(0.0, 0.034, 0.2)); K.on('body', 'steel', buckle(q.p.addScaledVector(q.n, 0.007), q.n, V3(1, 0, 0), 0.056, 0.046, 0xb8a06a)); }
    K.on('body', 'hide', put(tone(box(0.075, 0.085, 0.045, 0.014), dye(0x6a4a30, { wear: 0.2 })), -0.15, -0.005, 0.105, 0, -0.75, 0), put(tone(box(0.08, 0.04, 0.05, 0.012), dye(0x5a3e28, { wear: 0.2 })), -0.152, 0.024, 0.108, 0, -0.75, 0));
    { const sg = loft([0, 0.1, 0.5, 0.78, 0.84].map((v, i) => { const w = [0.029, 0.029, 0.025, 0.019, 0.006][i], t = [0.012, 0.012, 0.011, 0.009, 0.004][i]; return [[0, -v, w], [t, -v, w * 0.5], [t, -v, -w * 0.5], [0, -v, -w], [-t, -v, -w * 0.5], [-t, -v, w * 0.5]]; }).reverse(), dye(0x4e3826, { wear: 0.3 }));
      const tp = loft([0.76, 0.8, 0.86].map((v, i) => { const w = [0.023, 0.02, 0.005][i], t = [0.012, 0.011, 0.004][i]; return [[0, -v, w], [t, -v, w * 0.5], [t, -v, -w * 0.5], [0, -v, -w], [-t, -v, -w * 0.5], [-t, -v, w * 0.5]]; }).reverse(), 0x8e8878), mo = loft([-0.004, 0.05].map((v) => { const w = 0.031, t = 0.0145; return [[0, -v, w], [t, -v, w * 0.5], [t, -v, -w * 0.5], [0, -v, -w], [-t, -v, -w * 0.5], [-t, -v, w * 0.5]]; }).reverse(), 0x8e8878);
      K.on('off', 'hide', sg); K.on('off', 'steel', tp, mo); K.after = (f) => hung(f, [0.208, 0.02, 0.04], [0.1, -0.8, -0.58], 0.86); }
    // leather on the forearms, laced
    { const c = dye(0x5a3e2a, { wear: 0.25 }); K.both('el', 'hide', tint(same('bracer', () => carve((x, y, z) => s.smax(foreArm(s, x, y, z, 0.0215), Math.max(y + 0.055, -0.235 - y), 0.006), [-0.09, -0.25, -0.09], [0.09, -0.04, 0.09], 0.0125, WHITE, {})), c)); const f2 = (x, y, z) => foreArm(s, x, y, z, 0.024); for (const y of [-0.09, -0.145, -0.2]) K.both('el', 'hide', strap(f2, ring(0.08, y, 8), 0.014, 0.0035, 0x3a281c, { shut: true, n: 18 })); }
    armCloth(K, 0.011);
    // ---- the head: hair to the collar pushed back, a short beard, an old cut across the nose
    const face = head(K, { f: 'a', skin: 0xb08a70, hair: 0x4a3626, beard: 0.72, bh: 0x3e2e20, iris: 0x33443f, lift: -0.0014, marks: (x, y, z, c) => { const t = (x + 0.034) / 0.075; return t > 0 && t < 1 && z > 0.06 ? mix(c, [c[0] * 1.15, c[1] * 0.92, c[2] * 0.88], ss(0.0032, 0.001, Math.abs(y - 0.118 + 0.022 * t)) * 0.8) : c; } });
    hair(K, face, (x, y, z) => { const ax = Math.abs(x), a = Math.abs(Math.atan2(x, z + 0.015)), st = 0.0028 * Math.sin(Math.atan2(x, z + 0.02) * 11 + y * 26 + 2 * nz(x * 6, y * 6, z * 6)) + 0.0022 * nz(x * 24, y * 9, z * 24); let d = s.ell(ax, y, z, 0, 0.143, -0.02, 0.107, 0.116, 0.121) + st; const hl = 0.198 - 0.052 * ss(0.5, 1.15, a) - 0.095 * ss(1.35, 1.9, a) - 0.08 * ss(1.9, 2.6, a); d = s.smax(d, hl - y, 0.008); d = s.smin(d, s.ell(ax, y, z, 0.045, 0.045, -0.085, 0.045, 0.075, 0.034) + st, 0.03); return s.smax(d, -s.ell(ax, y, z, 0.1, 0.108, 0.012, 0.022, 0.04, 0.03), 0.006); }, [-0.13, -0.05, -0.16], [0.13, 0.28, 0.13], 0x54402e, 0.12);
    K.on('head', 'skin', carve((x, y, z) => { const ax = Math.abs(x), a = Math.max(0, ax - 0.03), top = 0.066 + 0.55 * a, d = face(x, y, z) - 0.006 - 0.0025 * nz(x * 60, y * 60, z * 60) - 0.004 * ss(0.03, 0.0, y); return Math.max(d, y - top, -0.012 - z, -(Math.max(Math.abs(y - 0.0535) - 0.009, ax - 0.022, 0.08 - z))); }, [-0.09, -0.03, 0.0], [0.09, 0.12, 0.13], 0.0075, (x, y, z) => sc(lin(0x4a3524), 0.85 + 0.35 * nz(x * 50, y * 26, z * 50)), { ao: 0.4, drop: (x, y, z) => face(x, y, z) < -0.004 }));
    // ---- the sword
    const Bl = (v) => { const y = 0.062 + v * 0.93, w = (0.0265 - 0.0075 * v) * (v > 0.93 ? Math.sqrt(Math.max(0, (1 - v) / 0.07)) : 1) * (1 - 0.05 * ss(0.6, 0.95, nz(v * 40, 3, 7))), t = 0.0042 - 0.0016 * v, f = v < 0.62 ? 0.45 : 0.75; return [[0, y, w], [t, y, w * 0.42], [t * f, y, 0], [t, y, -w * 0.42], [0, y, -w], [-t, y, -w * 0.42], [-t * f, y, 0], [-t, y, w * 0.42]]; };
    const stl = steelDye(0xd4d6d8, 0.16);
    K.on('wep', 'steel', loft(Array.from({ length: 27 }, (_, i) => Bl(Math.min(0.9995, i / 26))).reverse(), (x, y, z) => { const e = Math.abs(z) > 0.014 ? 1.22 : Math.abs(z) < 0.006 ? 0.72 : 0.95; return sc(stl(x, y, z), e); }));
    { const gd = loft([-0.108, -0.1, -0.03, 0, 0.03, 0.1, 0.108].map((z, i) => { const h = [0.006, 0.0095, 0.0075, 0.012, 0.0075, 0.0095, 0.006][i], w = [0.006, 0.0095, 0.007, 0.014, 0.007, 0.0095, 0.006][i], y = 0.05 + 0.014 * (z / 0.1) ** 2; return [[-w, y - h, z], [w, y - h, z], [w, y + h, z], [-w, y + h, z]]; }), steelDye(0x9a968c, 0.5));
      K.on('wep', 'steel', gd, put(tone(lathe([[0, -0.022], [0.012, -0.022], [0.0225, -0.012], [0.025, 0], [0.0225, 0.012], [0.012, 0.022], [0, 0.022]], 16), steelDye(0x9a968c, 0.5)), 0, -0.176, 0, 0, 0, PI / 2)); }
    { const gr = []; for (let i = 0; i <= 26; i++) gr.push([0.0125 + 0.0016 * Math.sin(i * PI) + (i % 2 ? 0.0016 : 0) + 0.002 * Math.sin(i / 26 * PI), -0.156 + i / 26 * 0.196]); const h = put(lathe(gr, 12), 0, 0, 0, 0, 0, 0, 0.88, 1, 1.15); K.on('wep', 'hide', tone(h, dye(0x4a3222, { wear: 0.3 }))); }
    K.tip = [0, 0.985, 0]; K.len = 0.99;
    // the jacket's skirt
    const jc = dye(JK, { wear: 0.24, s: 4, dirt: 0.35, low: 0 });
    K.cloths.push({ bone: 'body', n: 30, m: 5, mat: 'hide', shut: false, wide: 1.25, top: (u) => { const a = 0.12 + (PI * 2 - 0.2) * u; return [Math.sin(a) * 0.197, 0.05 - 0.012 * Math.cos(a), Math.cos(a) * 0.156]; }, out: (u) => { const a = 0.12 + (PI * 2 - 0.2) * u; return [Math.sin(a), 0, Math.cos(a)]; }, len: () => 0.285, flare: 0.26, deep: 0.007, folds: 5, stiff: 0.55, col: (u, v) => sc(jc(u * 3, 0.5 - v * 0.2, v), v > 0.92 ? 0.62 : 1 - 0.25 * ss(0.2, 0, v)) });
    const R1 = pose({ y: 0.875, b: 0.07, bt: -0.3, c: 0.06, t: 0.1, R: [-0.05, -0.36, 0.33], RD: [0.12, 0.66, 0.74], rf: 0, lf: 0, on: 1, o: -0.115, f0: [-0.17, -0.27, -0.55], f1: [0.12, 0.2, 0.08], re: [-0.8, -0.7, -0.2], le: [0.9, -0.6, 0] });
    K.P = {
      idle: pose({ R: [-0.29, -0.565, 0.1], RD: [-0.16, -0.42, 0.9], rf: 0, re: [-0.5, -0.2, -0.9], cr: 0.02, f0: [-0.15, -0.05, -0.35], f1: [0.12, 0.07, 0.15] }),
      rest: pose({ R: [-0.175, -0.22, 0.24], RD: [-0.03, 0.8, -0.6], rf: 0, re: [-0.7, -0.7, 0.2], L: [0.2, -0.47, 0.08], cr: -0.03, br: 0.03, f0: [-0.15, -0.05, -0.35], f1: [0.13, 0.09, 0.2] }),
      ready: R1, run: pose({ y: 0.87, b: 0.2, c: 0.05, R: [-0.31, -0.4, 0.14], RD: [-0.2, 0.86, -0.45], rf: 0, L: [0.3, -0.36, 0.16], lf: 1, re: [-0.5, -0.5, -0.8] }),
      blow: [
        [[0, null], [0.13, pose({ y: 0.89, b: -0.02, bt: -0.4, c: -0.05, t: -0.35, R: [-0.24, 0.05, 0.02], RD: [-0.35, 0.72, -0.6], rf: 0, L: [0.14, -0.2, 0.34], lf: 1, re: [-0.9, 0.1, -0.3], f0: [-0.17, -0.27, -0.6], f1: [0.12, 0.3, 0.05] })], [0.24, pose({ y: 0.83, pz: 0.12, b: 0.2, bt: 0.0, c: 0.12, t: 0.28, R: [-0.03, -0.27, 0.5], RD: [0.28, -0.02, 0.96], rf: 0, L: [0.3, -0.36, 0.02], lf: 1, f0: [-0.17, -0.27, -0.6], f1: [0.12, 0.42, 0.05] }), 1], [0.33, pose({ y: 0.82, pz: 0.12, b: 0.24, bt: 0.12, c: 0.16, t: 0.45, R: [0.2, -0.47, 0.3], RD: [0.82, -0.5, 0.3], rf: 0, L: [0.33, -0.34, -0.1], lf: 1, f0: [-0.17, -0.27, -0.6], f1: [0.12, 0.42, 0.05] }), 2], [0.64, null]],
        [[0, null], [0.13, pose({ y: 0.88, b: 0.05, bt: 0.1, c: 0.05, t: 0.5, R: [0.24, -0.22, 0.22], RD: [0.75, 0.35, -0.55], rf: 0, lf: 0, on: 0.0, L: [0.3, -0.42, 0.1], re: [-0.3, -0.3, 0.9], f0: [-0.17, -0.2, -0.6], f1: [0.12, 0.3, 0.05] })], [0.24, pose({ y: 0.83, pz: 0.12, b: 0.17, bt: -0.2, c: 0.1, t: -0.15, R: [-0.12, -0.24, 0.52], RD: [-0.12, 0.06, 0.99], rf: 0, L: [0.32, -0.36, 0.0], f0: [-0.17, -0.2, -0.6], f1: [0.12, 0.42, 0.05] }), 1], [0.34, pose({ y: 0.83, pz: 0.1, b: 0.12, bt: -0.35, c: 0.06, t: -0.4, R: [-0.46, -0.18, 0.2], RD: [-0.82, 0.3, 0.25], rf: 0, L: [0.3, -0.3, 0.1], f0: [-0.17, -0.2, -0.6], f1: [0.12, 0.42, 0.05] }), 2], [0.64, null]],
      ],
    };
  };

  // ---- the bowman: a hood and a cloak the colour of moss over a wool coat, a quiver of hide behind the right shoulder, a bow of yew as
  // tall as a man's chin; the stave bends and the string follows the hand
  const BOW = { h: 0.8, z: 0.17, draw: 0.5 };
  const bowTip = (b) => [BOW.h - 0.11 * b, -BOW.z - 0.2 * b];
  function bowShape(f) {
    const R = 17, C = 6, nv = (R * 2 - 1) * C + 12, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = [], w = woodDye(0x9a6e3e), g0 = lin(0x4a3222), st = lin(0xc8bc9c), M = R * 2 - 1;
    for (let j = 0; j < M; j++) { const t = (j - R + 1) / (R - 1); for (let i = 0; i < C; i++) { const k = j * C + i, c = Math.abs(t) < 0.075 ? g0 : Math.abs(t) > 0.975 ? lin(0xb8a888) : w(i * 0.02, t, 0.3); col.set(c, k * 3); if (j < M - 1) { const i2 = (i + 1) % C; idx.push(k, k + C, j * C + i2, j * C + i2, k + C, (j + 1) * C + i2); } } }
    const s0 = M * C; for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const k = s0 + j * 4 + i; col.set(st, k * 3); if (j < 2) { const i2 = (i + 1) % 4; idx.push(k, k + 4, s0 + j * 4 + i2, s0 + j * 4 + i2, k + 4, s0 + (j + 1) * 4 + i2); } }
    const g = new THREE.BufferGeometry(), pa = new THREE.BufferAttribute(pos, 3), na = new THREE.BufferAttribute(nor, 3); pa.setUsage(THREE.DynamicDrawUsage); na.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(V3(0, 0, -0.2), 1.1);
    const big = new Float32Array(nv * 3), h = new THREE.BufferGeometry(), ha = new THREE.BufferAttribute(big, 3); ha.setUsage(THREE.DynamicDrawUsage); h.setAttribute('position', ha); h.setIndex(idx); h.boundingSphere = g.boundingSphere;
    const o = new THREE.Mesh(g, sheetMat('skin')); o.castShadow = true; f.N.wep.add(o); f.hulls.push({ o: f.N.wep, g: h });
    // b: how far it is bent, n: where the string is held ([x, y, z] in the bow's own space; at rest between its ends)
    f.bend = (b, n) => {
      const [ty, tz] = bowTip(b);
      for (let j = 0; j < M; j++) {
        const t = (j - R + 1) / (R - 1), a = Math.abs(t), y = ty * t, z = tz * Math.pow(a, 1.75 + 0.35 * b) + (a > 0.93 ? (a - 0.93) * 0.35 : 0), dz = tz * (1.75 + 0.35 * b) * Math.pow(a, 0.75 + 0.35 * b) * Math.sign(t), l = hyp(ty, dz), r = a < 0.075 ? 0.0165 : 0.0148 - 0.0085 * a;
        for (let i = 0; i < C; i++) { const q = i / C * PI * 2 + 0.52, nx = Math.cos(q), nn = Math.sin(q), k = (j * C + i) * 3, ny = -dz / l * nn, nq = ty / l * nn; pos[k] = nx * r; pos[k + 1] = y + ny * r; pos[k + 2] = z + nq * r * 1.15; nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nq; }
      }
      const S3 = [[0, -ty * 0.985, tz * 0.975], n || [0, 0, tz * 0.975], [0, ty * 0.985, tz * 0.975]];
      for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const q = i / 4 * PI * 2 + 0.785, k = (s0 + j * 4 + i) * 3; pos[k] = S3[j][0] + Math.cos(q) * 0.0026; pos[k + 1] = S3[j][1]; pos[k + 2] = S3[j][2] + Math.sin(q) * 0.0026; nor[k] = Math.cos(q); nor[k + 1] = 0; nor[k + 2] = Math.sin(q); }
      for (let i = 0; i < pos.length; i++) big[i] = pos[i] + nor[i] * 0.011;
      pa.needsUpdate = na.needsUpdate = ha.needsUpdate = true;
    };
    f.bend(0); f.bn = 0;
  }
  // an arrow from its nock at 0 along +z
  function arrow(len) {
    const L = [put(tone(cyl(0.0042, 0.0042, len, 6), 0xb0905c), 0, 0, len / 2, PI / 2, 0, 0)];
    const hd = loft([[0.0, 0.0045, 0.0045], [0.012, 0.013, 0.0035], [0.045, 0.0002, 0.0002]].map(([z, a, b]) => [[a, 0, z + len], [0, b, z + len], [-a, 0, z + len], [0, -b, z + len]]), 0x9a9890);
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2, q = loft([[0.02, 0.003, 0.012], [0.035, 0.003, 0.021], [0.085, 0.003, 0.014], [0.1, 0.003, 0.004]].map(([z, r0, r1]) => { const c = Math.cos(a), s = Math.sin(a), e = 0.0008; return [[c * r0 - s * e, s * r0 + c * e, z], [c * r1 - s * e, s * r1 + c * e, z], [c * r1 + s * e, s * r1 - c * e, z], [c * r0 + s * e, s * r0 - c * e, z]]; }), i ? 0x8a8478 : 0xb8ae98); L.push(q); }
    return cat([...L, hd]);
  }
  TYPE.bow = (K) => {
    K.build = build({ gear: (v) => { if (v.z > -0.163) return false; v.x += v.y > 0.3 ? 0.014 : 0; v.z += 0.012; return true; } });
    const s = S(), MOSS = 0x84805a, TUN = 0x9a8e70, cl = dye(MOSS, { wear: 0.2, s: 2 }), tu = dye(TUN, { wear: 0.16, s: 6 }), BR = 0x5e452e;
    limbs(K, { legs: 0x6e5e4c, boots: 0x7a5c40, sleeve: TUN, sleeveG: 0.006, glove: 0x6a4e36, over: [TUN, -0.17], open: [false, false] });
    // the coat, laced at the throat; the hood's skirt over the shoulders, its edge cut in points
    const fc = (x, y, z) => torso(s, x, y, z, 0.013) + 0.0026 * Math.sin(y * 52 + 9 * x + 2 * Math.sin(z * 20)) * ss(0.25, 0.02, y);
    K.on('chest', 'cloth', carve(fc, [-0.31, -0.1, -0.18], [0.31, 0.62, 0.18], 0.0165, tu, { drop: (x, y, z) => y < -0.05 || y > 0.5 }));
    const edge = (x, z) => { const a = Math.atan2(x, z); return 0.355 + 0.075 * Math.abs(Math.cos(a)) * 0 + 0.028 * Math.abs(((a / PI * 7 + 20) % 1) - 0.5) * 2 - 0.06 * ss(0.05, 0.16, Math.abs(z)); };
    const fm = (x, y, z) => { const a = Math.atan2(x, z); return s.smax(torso(s, x, y, z, 0.034 - 0.012 * ss(0.42, 0.52, y)) + 0.005 * Math.sin(a * 9 + 2 * Math.sin(y * 12)) * ss(0.52, 0.38, y), edge(x, z) - y, 0.006); };
    K.on('chest', 'cloth', carve(fm, [-0.34, 0.26, -0.21], [0.34, 0.64, 0.21], 0.0135, (x, y, z, a, b) => sc(cl(x, y, z, a, b), y < edge(x, z) + 0.012 ? 0.7 : 1), { ao: 0.7 }));
    // ---- the quiver on its strap: rolled hide, a rim, the arrows' feathers over the shoulder
    { const A = V3(0.075, 0.1, -0.235), Bq = V3(-0.165, 0.545, -0.225), dir = Bq.clone().sub(A), L = dir.length(), qv = lathe([[0, 0], [0.034, 0], [0.042, 0.012], [0.05, L * 0.6], [0.055, L - 0.012], [0.058, L - 0.012], [0.058, L], [0.047, L], [0.044, L - 0.08], [0, L - 0.08]], 14), hd = dye(0x7a5636, { wear: 0.3, s: 9 });
      K.on('chest', 'hide', tone(along(qv, A, dir), hd)); for (const t of [0.12, 0.55, 0.9]) K.on('chest', 'hide', along(tone(lathe([[0.046 + 0.01 * t, 0], [0.053 + 0.008 * t, 0.003], [0.053 + 0.008 * t, 0.021], [0.046 + 0.01 * t, 0.024]], 14), dye(0x4a3424)), A.clone().addScaledVector(dir, t), dir));
      const ar = arrow(0.54), qd = dir.clone().normalize(); for (let i = 0; i < 7; i++) { const a = i / 6 * PI * 2, r = i ? 0.027 : 0, g = ar.clone(); put(g, r * Math.cos(a), 0, r * Math.sin(a), PI / 2, 0, i * 0.9); K.on('chest', 'skin', along(put(g, 0, L + 0.1 + 0.035 * ((i * 37 % 10) / 10), 0), A, qd)); }
      const f2 = (x, y, z) => torso(s, x, y, z, 0.039); K.on('chest', 'hide', strap(f2, [[-0.15, 0.55, 0.02], [-0.13, 0.48, 0.16], [-0.04, 0.33, 0.2], [0.07, 0.16, 0.2], [0.19, 0.06, 0.08], [0.19, 0.06, -0.08], [0.08, 0.15, -0.2], [-0.05, 0.33, -0.2], [-0.14, 0.5, -0.14]], 0.03, 0.005, BR, { n: 48, shut: true, lift: 0 })); const q = onto(f2, V3(0.01, 0.25, 0.2)); K.on('chest', 'steel', buckle(q.p.addScaledVector(q.n, 0.004), q.n, V3(1, -1.4, 0), 0.04, 0.032, 0xb8a06a)); }
    // the belt with a knife and a pouch of spare strings
    const fb = (x, y, z) => hipsD(s, x, y, z, 0.022), wb = hug((x, y, z) => hipsD(s, x, y, z, 0.016), 0.07); K.on('body', 'cloth', carve((x, y, z) => hipsD(s, x, y, z, 0.01), [-0.24, -0.2, -0.17], [0.24, 0.14, 0.17], 0.017, tu, { drop: (x, y, z) => y < 0.03 })); K.on('body', 'hide', strap(fb, ring(0.2, 0.07, 14, -0.008), 0.038, 0.006, BR, { shut: true, n: 36 }));
    { const q = onto(fb, V3(0, 0.062, 0.2)); K.on('body', 'steel', buckle(q.p.addScaledVector(q.n, 0.006), q.n, V3(1, 0, 0), 0.05, 0.042)); }
    K.on('body', 'hide', put(tone(box(0.07, 0.08, 0.04, 0.014), dye(0x6a4c32, { wear: 0.25 })), 0.15, 0.02, 0.125, 0, 0.72, 0), put(tone(box(0.03, 0.19, 0.016, 0.006), dye(0x503824, { wear: 0.25 })), -0.222, -0.03, 0.05, 0.12, 1.2, -0.1), put(tone(cyl(0.011, 0.013, 0.09, 8), woodDye(0x8a6844)), -0.22, 0.105, 0.038, 0.12, 1.2, -0.1));
    // the bracer on the bow arm, the wrapped forearm on the other
    { const c = dye(0x6a4a2e, { wear: 0.28 }), f2 = (x, y, z) => foreArm(s, x, y, z, 0.022); K.on('el1', 'hide', tint(same('bracer', () => carve((x, y, z) => s.smax(foreArm(s, x, y, z, 0.0215), Math.max(y + 0.055, -0.235 - y), 0.006), [-0.09, -0.25, -0.09], [0.09, -0.04, 0.09], 0.0125, WHITE, {})), c)); for (const y of [-0.085, -0.205]) K.on('el1', 'hide', strap(f2, ring(0.08, y, 8), 0.013, 0.0035, 0x3c2a1c, { shut: true, n: 16 }));
      const wr = dye(0xa89a7c, { wear: 0.18 }); K.on('el0', 'cloth', carve((x, y, z) => s.smax(foreArm(s, x, y, z, 0.013 + 0.004 * Math.abs(Math.sin((y + 0.03 * Math.atan2(x, z) / PI) * 105))), Math.max(y + 0.07, -0.265 - y), 0.004), [-0.08, -0.28, -0.08], [0.08, -0.06, 0.08], 0.0095, wr, {})); }
    armCloth(K, 0.006);
    // ---- the head in the hood: a lean face, a scarf drawn up under the chin
    const face = head(K, { f: 'b', skin: 0xa47e64, hair: 0x2e241c, beard: 0.4, iris: 0x4a3a22, lift: -0.0006, keep: (x, y, z) => z > -0.02 });
    const hood = (x, y, z) => { const ax = Math.abs(x); let d = s.ell(ax, y, z, 0, 0.13, -0.022, 0.128, 0.146, 0.143); d = s.smin(d, s.ell(ax, y, z, 0, 0.2, -0.115, 0.06, 0.055, 0.07), 0.07); d = s.smin(d, s.cone(ax, y, z, 0, 0.02, -0.03, 0, -0.06, -0.025, 0.115, 0.115), 0.05); return d + 0.004 * Math.sin(y * 45 + ax * 22) * ss(-0.02, -0.1, z); };
    const mouth = (x, y, z) => s.smin(s.ell(Math.abs(x), y, z, 0, 0.108, 0.115, 0.083, 0.112, 0.13), s.ell(Math.abs(x), y, z, 0, 0.12, -0.012, 0.112, 0.122, 0.12), 0.02);
    K.on('head', 'cloth', carve((x, y, z) => s.smax(s.smax(hood(x, y, z), -mouth(x, y, z), 0.012), -0.085 - y, 0.01), [-0.15, -0.1, -0.2], [0.15, 0.3, 0.14], 0.0105, (x, y, z, a, b) => sc(cl(x, y, z, a, b), mouth(x, y, z) < 0.006 && hood(x, y, z) < -0.012 ? 0.42 : mouth(x, y, z) < 0.02 ? 0.82 : 1), { ao: 0.45 }));
    { const sf = dye(0x76685a, { wear: 0.2, s: 3 }); K.on('head', 'cloth', carve((x, y, z) => s.smax(s.smin(s.tor(x, y, z, 0, -0.012, 0.012, 0, 1, 0.12, 0.072, 0.03), s.tor(x, y, z, 0, 0.012, 0.02, 0, 1, 0.3, 0.07, 0.021), 0.012) + 0.0035 * Math.sin(y * 130 + 6 * x), -(z + 0.045), 0.01), [-0.12, -0.07, -0.08], [0.12, 0.06, 0.135], 0.0095, sf, { ao: 0.7 })); }
    // ---- the cloak: from the shoulders down the back to the calf, its hem worn ragged
    const cd = dye(MOSS, { wear: 0.24, s: 8, dirt: 0.8, low: -0.62 }), hem = (u) => 0.93 + 0.03 * nz(u * 9, 2, 5) + 0.012 * nz(u * 40, 1, 3);
    K.cloths.push({ bone: 'chest', n: 28, m: 9, mat: 'cloth', wide: 1.4, top: (u) => { const a = 1.12 + (PI * 2 - 2.24) * u; return [Math.sin(a) * 0.225, 0.452 + 0.02 * Math.abs(Math.sin(a)), Math.cos(a) * 0.142 - 0.012]; }, out: (u) => { const a = 1.12 + (PI * 2 - 2.24) * u; return [Math.sin(a), 0, Math.cos(a) * 1.1]; }, len: hem, flare: 0.17, deep: 0.02, folds: 6, stiff: 0.25, col: (u, v) => sc(cd(u * 3, -v * 0.8, v), v > 0.965 ? 0.6 : 1 - 0.2 * Math.cos(u * PI * 12) * 0.5 - 0.1 * ss(0.25, 0, v)),
      free: true, caps: (f) => { const a = add(f.O, QM.rot(f.qb, [0.06, -0.02, 0.02])), b = add(f.O, QM.rot(f.qb, [-0.06, -0.02, 0.02])), c = add(f.Oc, QM.rot(f.qc, [0.07, 0.3, 0.02])), d = add(f.Oc, QM.rot(f.qc, [-0.07, 0.3, 0.02])); return [[a, c, 0.155, 0.158], [b, d, 0.155, 0.158]]; } });
    { const q = dye(TUN, { wear: 0.18, s: 5, dirt: 0.4, low: -0.2 }); K.cloths.push({ bone: 'body', n: 28, m: 4, mat: 'cloth', wide: 1.2, top: (u) => { const a = 0.05 + (PI * 2 - 0.1) * u; return wb(a); }, out: (u) => { const a = 0.05 + (PI * 2 - 0.1) * u; return [Math.sin(a), 0, Math.cos(a)]; }, len: () => 0.28, flare: 0.22, deep: 0.007, folds: 6, stiff: 0.45, col: (u, v) => sc(q(u * 3, -v * 0.25, v), v > 0.9 ? 0.62 : 1) }); }
    // ---- the bow in the left hand, the arrow at the string
    K.wepIn = 1; K.on('off', 'skin', arrow(0.7)); K.tip = [0, 0.03, 0.06]; K.extra = bowShape;
        K.follow = (f, p, a1, G0) => { f.qB = QM.mul(a1.q, WQ); if (p.dr <= 0) return G0; const n = add(a1.G, QM.rot(f.qB, [0, 0.012, -BOW.z * 0.975 - BOW.draw * p.dw])); return add(sc(G0, 1 - p.dr), sc(n, p.dr)); };
    K.hold = (f, p, o, dt, a0, a1) => {
      const on = p.dr > 0.96; if (on) { const l = QM.rot(QM.inv(f.qB), sub(a0.G, a1.G)); f.bn = U.clamp((-l[2] - BOW.z) / BOW.draw, 0, 1); f.bend(f.bn, l); } else { f.bn = f.bn > 0.02 ? Math.max(0, f.bn - dt * 14) : 0; f.bend(f.bn * 0.6 + (f.bn > 0 ? 0.05 * Math.sin(f.bn * 60) : 0)); }
      const A = f.N.off; A.visible = p.ar > 0.5; if (!A.visible) return; const k = ss(0.15, 0.85, p.dr), z = nrm(add(sc(nrm(sub(add(a1.G, QM.rot(f.qB, [-0.02, 0.03, 0.0])), a0.G)), k), sc(nrm(QM.rot(QM.mul(a0.q, WQ), [0, -0.75, 0.66])), 1 - k))); let x = cross([0, 1, 0], z); x = hyp(x[0], x[1], x[2]) > 0.01 ? nrm(x) : [1, 0, 0];
      const at = add(a0.G, sc(z, -0.06 * (1 - k))); A.position.set(at[0], at[1], at[2]); setQ(A, QM.basis(x, cross(z, x), z));
    };
    const BO = { L: [-0.16, 0.12, 0.78], LD: [-0.1, 1, 0], LK: [0, 0, 1], lk: 1, lf: 0, le: [0.7, -0.6, 0.2], RD: [0, 1, 0], RK: [0, 0.05, 1], rk: 0.6, rf: 0, re: [-0.4, 0.4, -1.1], bt: -1.2, t: -0.5, y: 0.9, f0: [-0.02, -0.28, -1.25], f1: [0.03, 0.26, -0.75], b: 0.0, c: 0.0, aim: 1 };
    const N0 = { bt: -0.4, t: 0.05, y: 0.895, L: [0.05, -0.26, 0.56], LD: [0.5, 0.84, 0.05], LK: [-0.25, -0.1, 1], lk: 1, lf: 0, R: [-0.05, -0.3, 0.3], RD: [0.5, 0.84, 0], RK: [0.5, -0.2, 0.7], rk: 0.4, rf: 0, dr: 1, ar: 1, dw: 0, re: [-0.73, -0.4, -0.24], le: [0.7, -0.7, 0], f0: [-0.04, -0.24, -1.1], f1: [0.05, 0.2, -0.6], b: 0.05, c: 0.06, hp: 0.05 };
    K.P = Object.assign(downWith({ LK: [0.95, 0.25, 0.1], lk: 0.8 }), {
      idle: pose({ L: [0.27, -0.33, 0.33], LD: [0.06, 0.98, 0.12], LK: [0.15, -0.1, 1], lk: 0.8, lf: 0, R: [-0.27, -0.5, 0.08], cr: 0.02 }),
      rest: pose({ L: [0.26, -0.33, 0.35], LD: [-0.1, 0.99, 0.1], LK: [0.1, -0.1, 1], lk: 0.8, lf: 0, R: [-0.2, -0.36, 0.1], re: [-0.9, -0.3, -0.5], rf: 0.4, RD: [0, 0.3, 1], cr: -0.03, br: 0.03 }),
      ready: pose(N0), run: pose({ y: 0.87, b: 0.2, c: 0.05, L: [0.33, -0.47, 0.12], LD: [-0.05, 0.36, 0.93], LK: [0.5, -0.8, 0.2], lk: 0.5, lf: 0, R: [-0.28, -0.34, 0.16] }),
      blow: [[[0, null], [0.3, pose(Object.assign({}, BO, { dr: 1, ar: 1, dw: 0.97 })), 2], [0.42, pose(Object.assign({}, BO, { dr: 1, ar: 1, dw: 1 }))], [0.45, pose(Object.assign({}, BO, { R: [-0.12, 0.09, -0.02], ar: 0, dr: 0 })), 2], [0.58, pose(Object.assign({}, BO, { R: [-0.15, 0.07, -0.08], ar: 0, L: [0.07, 0.0, 0.8], LD: [-0.05, 0.98, 0.18] }))],
        [0.76, pose(Object.assign({}, BO, { bt: -0.8, t: -0.3, L: [0.16, -0.22, 0.6], LD: [0.35, 0.9, 0.05], R: [-0.13, 0.2, -0.22], RD: [0.2, -0.75, -0.6], rk: 0, re: [-0.6, 0.7, -0.4], aim: 0, hp: 0.1, ar: 0.0 }))], [0.8, pose(Object.assign({}, BO, { bt: -0.8, t: -0.3, L: [0.16, -0.24, 0.6], LD: [0.38, 0.9, 0.05], R: [-0.13, 0.24, -0.2], RD: [0.2, -0.75, -0.6], rk: 0, re: [-0.6, 0.7, -0.4], aim: 0, hp: 0.1, ar: 1 }))],
        [0.93, pose(Object.assign({}, BO, { bt: -0.75, t: -0.28, L: [0.16, -0.28, 0.56], LD: [0.45, 0.86, 0.05], R: [-0.24, 0.0, 0.18], RD: [0.3, 0.2, -0.9], rk: 0, re: [-0.8, 0.1, -0.4], aim: 0, ar: 1, hp: 0.25 }))], [1.07, pose(N0)], [1.1, null]]],
    });
  };

  // ---- the shield bearer: a broad-brimmed iron hat over mail, a breastplate on a quilted coat, a shield of boards that covers him from
  // chin to knee, a short hammer
  TYPE.shield = (K) => {
    K.build = build({ at: [0.202, 0.458], C: BUILD.C.map(([y, a, b]) => [y, a < 1 ? a + 0.03 : a, b]) });
    const s = S(), KC = G.avatar.KC, QU = 0xa8946a, st = steelDye(0x84878c, 0.55), sd = steelDye(0x6c6e72, 0.45), BR = 0x54402c;
    const quilt = (hex, k) => { const d = dye(hex, { wear: 0.16, s: 4 }); return (x, y, z, a, b) => { const an = Math.atan2(x, z) * 0.1 * (k || 1), u = Math.abs(((an + y) * 16 + 40) % 1 - 0.5) * 2, v = Math.abs(((an - y) * 16 + 40) % 1 - 0.5) * 2; return sc(d(x, y, z, a, b), Math.min(u, v) < 0.14 ? 0.62 : 1.03); }; };
    limbs(K, { legs: 0x6a6258, boots: 0x5c4632, sleeve: QU, sleeveG: 0.015, glove: 0x5a4432, over: [QU, -0.24] });
    K.on('chest', 'cloth', carve((x, y, z) => torso(s, x, y, z, 0.016), [-0.31, -0.1, -0.18], [0.31, 0.62, 0.18], 0.0165, quilt(QU), { drop: (x, y, z) => y < -0.05 || y > 0.45 || (y > 0.05 && Math.abs(x) < 0.17) }));
    // breast and back: a ridge down the middle, the arms' openings and the neck turned over, buckled at the sides
    const fp = (x, y, z) => { const ax = Math.abs(x); let d = torso(s, x, y, z, 0.03) - (z > 0 ? 0.02 * Math.exp(-((x / 0.05) ** 2)) * ss(0, 0.06, z) * ss(-0.02, 0.2, y) : 0); const hole = Math.min(s.ell(ax, y, z, 0.27, 0.45, 0, 0.105, 0.16, 0.2), s.ell(ax, y, z, 0, 0.6, 0.03, 0.12, 0.125, 0.2)); d = s.smax(d, -hole, 0.008); d = s.smax(d, 0.02 - y, 0.006); return s.smin(d, Math.max(torso(s, x, y, z, 0.036), Math.abs(hole - 0.012) - 0.007, 0.02 - y), 0.004); };
    K.on('chest', 'steel', carve(fp, [-0.27, -0.01, -0.19], [0.27, 0.58, 0.21], 0.0158, (x, y, z) => { const c = st(x, y, z), n = Math.exp(-((x / 0.012) ** 2)) * ss(0.05, 0.12, z); return sc(c, 1 + 0.25 * n - 0.28 * ss(0.1, 0.6, nz2(x * 1.7 + 1, y * 1.7, z * 1.7))); }, { ao: 0.5 }));
    const f3 = (x, y, z) => torso(s, x, y, z, 0.033); for (const y of [0.12, 0.24]) for (const e of [-1, 1]) { K.on('chest', 'hide', strap(f3, [[e * 0.2, y, 0.09], [e * 0.24, y, 0], [e * 0.2, y, -0.09]], 0.024, 0.005, BR, { n: 8 })); const q = onto(f3, V3(e * 0.23, y, 0.03)); K.on('chest', 'steel', buckle(q.p.addScaledVector(q.n, 0.005), q.n, V3(0, 0, 1), 0.032, 0.026)); }
    // the lames below it, the belt over them
    const fb = (x, y, z) => hipsD(s, x, y, z, 0.03); K.on('body', 'cloth', carve((x, y, z) => hipsD(s, x, y, z, 0.014), [-0.24, -0.2, -0.17], [0.24, 0.16, 0.17], 0.018, quilt(QU), { drop: (x, y, z) => y < 0.06 }));
    for (let i = 0; i < 3; i++) K.on('body', 'steel', plate((u, v) => { const a = -PI + u * PI * 2, y = 0.13 - i * 0.045 - v * 0.055, r = 0.012 * v + i * 0.008; return [Math.sin(a) * (0.196 + r), y, Math.cos(a) * (0.15 + r)]; }, { nu: 26, nv: 2, closedU: true, th: 0.004, rim: 0.012, tile: [0.25, 0.25], col: (u, v, p) => sc(st(p.x, p.y, p.z), v > 0.8 ? 1.15 : v < 0.2 ? 0.55 : 0.92) }));
    const el = (x, y, z) => (hyp(x / 0.229, z / 0.183) - 1) * 0.183; K.on('body', 'hide', strap(el, ring(0.21, 0.0, 14, -0.008), 0.036, 0.006, BR, { shut: true, n: 34 })); { const q = onto((x, y, z) => el(x, y, z) - 0.006, V3(0, -0.008, 0.2)); K.on('body', 'steel', buckle(q.p, q.n, V3(1, 0, 0), 0.05, 0.042)); }
    // mail round the neck and over the points of the shoulders
    const mail = (x, y, z) => { const a = Math.atan2(x, z), r = 0.5 + 0.5 * Math.sin(y * 640 + 3.1 * Math.floor(a * 26)), q = 0.55 + 0.45 * r; return sc(sd(x, y, z), q * (0.8 + 0.3 * nz(x * 40, y * 40, z * 40))); };
    K.on('chest', 'steel', carve((x, y, z) => s.smax(torso(s, x, y, z, 0.026 + 0.003 * Math.sin(Math.atan2(x, z) * 8)), 0.43 - 0.05 * ss(0.1, 0.24, Math.abs(x)) - y, 0.006), [-0.33, 0.34, -0.19], [0.33, 0.63, 0.19], 0.0175, mail, { uv: 12, ao: 0.6, drop: (x, y, z) => y < 0.42 && Math.abs(x) < 0.17 }));
    // elbows and forearms plated, the knees too
    const cop = (rx, ry, rz) => plate((u, v) => { const a = (u * 2 - 1) * 1.45, e = 1.35 - v * 2.7, r = 1 + 0.05 * ss(0.8, 1, Math.abs(v * 2 - 1)); return [Math.sin(a) * Math.cos(e) * rx * r, Math.sin(e) * ry, Math.cos(a) * Math.cos(e) * rz * r]; }, { nu: 12, nv: 8, th: 0.004, rim: 0.008, tile: [0.25, 0.25], col: (u, v, p) => sc(st(p.x + 3, p.y, p.z), Math.abs(v - 0.5) < 0.05 ? 1.2 : 0.95) });
    K.both('el', 'steel', put(cop(0.071, 0.082, 0.075), 0, -0.005, 0, 0, PI, 0)); K.both('kn', 'steel', put(cop(0.08, 0.09, 0.086), 0, 0.0, 0.004));
    { const cu = plate((u, v) => { const a = -PI + u * PI * 2, y = -0.105 - v * 0.145, r = 0.066 - 0.016 * v + 0.006 * ss(0.12, 0, v); return [Math.sin(a) * r, y, Math.cos(a) * (r + 0.003)]; }, { nu: 16, nv: 5, closedU: true, th: 0.004, rim: 0.01, tile: [0.25, 0.25], col: (u, v, p) => sc(st(p.x + 5, p.y, p.z), v < 0.1 || v > 0.92 ? 1.18 : 0.94) }); K.both('el', 'steel', cu); }
    { const gv = plate((u, v) => { const a = (u * 2 - 1) * 1.7, y = -0.075 - v * 0.27; return [Math.sin(a) * (0.077 - 0.016 * v + 0.006 * Math.sin(v * 3)), y, Math.cos(a) * (0.082 - 0.012 * v) - 0.006]; }, { nu: 14, nv: 6, th: 0.004, rim: 0.01, tile: [0.25, 0.25], col: (u, v, p) => mix(sc(st(p.x + 9, p.y, p.z), Math.abs(u - 0.5) < 0.04 ? 1.2 : 0.95), lin(0x3a3024), 0.6 * ss(0.6, 1, v)) }); K.both('kn', 'steel', gv); }
    armCloth(K, 0.015);
    // ---- the head: a broad face with a heavy moustache in a coif of mail, the iron hat over it
    const face = head(K, { f: 'a', skin: 0xb48a72, hair: 0x6a4a2e, beard: 0.5, bh: 0x5a4430, iris: 0x4a5a62, lift: -0.0018, keep: (x, y, z) => z > -0.02 });
    K.on('head', 'skin', carve((x, y, z) => { const ax = Math.abs(x); return s.smin(s.cone(ax, y, z, 0.002, 0.0735, 0.114, 0.026, 0.066, 0.104, 0.0085, 0.0075), s.cone(ax, y, z, 0.026, 0.066, 0.104, 0.043, 0.038, 0.083, 0.0075, 0.0035), 0.006) + 0.0012 * nz(x * 90, y * 40, z * 90); }, [-0.06, 0.02, 0.06], [0.06, 0.095, 0.135], 0.0052, (x, y, z) => sc(lin(0x74522e), 0.85 + 0.3 * nz(x * 70, y * 30, z * 70)), { ao: 0.3 }));
    const cf = (x, y, z) => { const ax = Math.abs(x); let d = s.ell(ax, y, z, 0, 0.125, -0.018, 0.114, 0.125, 0.125); d = s.smin(d, s.cone(ax, y, z, 0, 0.03, -0.01, 0, -0.07, -0.012, 0.09, 0.1), 0.04); return s.smax(d, -s.ell(ax, y, z, 0, 0.1, 0.12, 0.066, 0.083, 0.13), 0.01); };
    K.on('head', 'steel', carve((x, y, z) => s.smax(s.smax(cf(x, y, z), y - 0.2, 0.01), -0.08 - y, 0.01), [-0.13, -0.095, -0.16], [0.13, 0.215, 0.125], 0.0118, mail, { uv: 12, ao: 0.4 }));
    { const pr = [[0, 0.285], [0.03, 0.283], [0.07, 0.268], [0.103, 0.235], [0.12, 0.196], [0.124, 0.172], [0.128, 0.166], [0.16, 0.152], [0.196, 0.13], [0.2, 0.126], [0.2, 0.122], [0.194, 0.123], [0.158, 0.143], [0.122, 0.156], [0.115, 0.17], [0.1, 0.22], [0.0, 0.262]].reverse(), h = lathe(pr, 28); put(h, 0, 0.012, -0.012, -0.1, 0, 0, 0.94, 1, 1.05);
      K.on('head', 'steel', tone(h, (x, y, z) => { const c = st(x + 1, y, z), r = hyp(x, z); return sc(c, (r > 0.185 ? 1.2 : y < 0.176 && y > 0.15 ? 0.6 : 0.95) * (1 - 0.25 * ss(0.1, 0.6, nz2(x * 2, y * 2, z * 2)))); }));
      K.on('head', 'steel', put(tone(tube([[0, 0.178, -0.132], [0, 0.236, -0.112], [0, 0.274, -0.066], [0, 0.288, 0], [0, 0.274, 0.066], [0, 0.236, 0.112], [0, 0.178, 0.132]], 0.0058, 20, 6), st), 0, 0.012, -0.012, -0.1, 0, 0)); for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * PI * 2; K.on('head', 'steel', rivet(V3(Math.sin(a) * 0.117, 0.193 + 0.0135 * Math.cos(a), Math.cos(a) * 0.131 - 0.03), V3(Math.sin(a), 0.1, Math.cos(a)), 0.006, 0x8c8a84)); }
      K.on('head', 'hide', cat([1, -1].map((e) => tone(tube([[e * 0.112, 0.15, 0.01], [e * 0.103, 0.09, 0.03], [e * 0.07, 0.022, 0.05], [e * 0.02, -0.002, 0.062]], 0.0055, 12, 5), 0x4a3524)))); }
    // ---- the coat's quilted skirt
    { const q = dye(QU, { wear: 0.18, s: 5, dirt: 0.5, low: -0.22 }); K.cloths.push({ bone: 'body', n: 32, m: 6, mat: 'cloth', shut: false, wide: 1.3, top: (u) => { const a = 0.06 + (PI * 2 - 0.12) * u; return [Math.sin(a) * 0.222, -0.004, Math.cos(a) * 0.177]; }, out: (u) => { const a = 0.06 + (PI * 2 - 0.12) * u; return [Math.sin(a), 0, Math.cos(a)]; }, len: () => 0.33, flare: 0.2, deep: 0.006, folds: 6, stiff: 0.45, col: (u, v) => sc(q(u * 3, -v * 0.33, v), (Math.abs((u * 32) % 2 - 1) < 0.35 ? 0.68 : 1) * (v > 0.93 ? 0.6 : 1)) }); }
    // ---- the hammer: a haft of ash, an iron head with a beak behind, straps of iron down the haft
    K.on('wep', 'skin', tone(put(cyl(0.0145, 0.0165, 0.6, 10), 0, 0.17, 0, 0, 0, 0, 0.85, 1, 1.1), woodDye(0x9a7448))); const ir = steelDye(0x84868a, 0.55);
    K.on('wep', 'hide', tone(put(lathe(Array.from({ length: 15 }, (_, i) => [0.0185 + (i % 2) * 0.0015, -0.1 + i / 14 * 0.19]), 10), 0, 0, 0), dye(0x4a3424, { wear: 0.3 })));
    K.on('wep', 'steel', tone(put(box(0.036, 0.05, 0.05, 0.008), 0, 0.44, 0), ir), loft([[0.022, 0.019], [0.05, 0.017], [0.056, 0.024], [0.088, 0.026], [0.094, 0.021]].map(([z, r]) => [[r, 0.44 - r, z], [r, 0.44 + r, z], [-r, 0.44 + r, z], [-r, 0.44 - r, z]]), ir), loft([[0.022, 0.018, 0.02, 0], [0.06, 0.012, 0.015, -0.004], [0.1, 0.007, 0.008, -0.018], [0.128, 0.0015, 0.002, -0.034]].map(([z, a, b, y]) => [[-a, 0.44 + y - b, -z], [-a, 0.44 + y + b, -z], [a, 0.44 + y + b, -z], [a, 0.44 + y - b, -z]]), ir), loft([[0.46, 0.012], [0.485, 0.01], [0.53, 0.001]].map(([y, r]) => [[r, y, r], [r, y, -r], [-r, y, -r], [-r, y, r]]), ir), put(tone(box(0.006, 0.16, 0.018, 0.002), ir), 0.0155, 0.34, 0), put(tone(box(0.006, 0.16, 0.018, 0.002), ir), -0.0155, 0.34, 0));
    for (const y of [0.29, 0.34]) for (const e of [-1, 1]) K.on('wep', 'steel', rivet(V3(e * 0.0185, y, 0), V3(e, 0, 0), 0.005, 0xa09c92)); K.tip = [0, 0.44, 0.09]; K.len = 0.52;
    // ---- the shield (`off`, on the left forearm): boards bent to a curve, painted ochre and soot long ago with the band's own colour
    // across them, an iron rim, a boss over the hand
    { const W = 0.6, H = 1.02, half = (v) => W / 2 * (v < 0.1 ? 0.9 + 0.1 * Math.sqrt(1 - ((0.1 - v) / 0.1) ** 2) : v > 0.62 ? 1 - 0.62 * Math.pow((v - 0.62) / 0.38, 1.9) : 1), bow = (x, y) => -0.62 * x * x - 0.05 * y * y + 0.03 * Math.exp(-((x / 0.05) ** 2)), pt = (u, v) => { const x = (u * 2 - 1) * half(v), y = H * (0.5 - v); return [x, y, bow(x, y)]; };
      const och = dye(0x86693a, { wear: 0.2, s: 11 }), sot = dye(0x3a352e, { wear: 0.25, s: 12 }), tl = dye(0x2c706a, { wear: 0.25, s: 13 }), wd = woodDye(0x7a6040);
      K.on('off', 'skin', plate(pt, { nu: 30, nv: 40, th: 0.016, inner: 'full', inCol: 1, col: (u, v, p, n) => { let c = p.x + p.y * 0.0 < 0 ? och(p.x, p.y, p.z) : sot(p.x, p.y, p.z); const pk = Math.abs(((p.x + 0.36) / 0.1) % 1 - 0.5) > 0.46; if (pk) c = sc(c, 0.45); const w = nz2(p.x * 13, p.y * 3.5, 4), e = ss(0.3, 0.62, w + 0.55 * ss(0.36, 0.5, Math.abs(p.y)) + 0.4 * ss(0.8, 1, Math.abs(u * 2 - 1))); c = mix(c, wd(p.x, p.y, p.z), 0.8 * e); const cut = Math.exp(-(((p.x * 0.8 - p.y * 0.35 + 0.11) / 0.004) ** 2)) * ss(0.2, 0.12, Math.abs(p.y - 0.12)) + Math.exp(-(((p.x * 0.9 + p.y * 0.5 - 0.16) / 0.0035) ** 2)) * ss(0.16, 0.1, Math.abs(p.y + 0.08)); return sc(mix(c, lin(0xc0a070), Math.min(1, cut) * 0.7), n.z < 0 ? 0.55 : 1); } }, V3(0, 0, -5)));
      K.on('off', 'skin', plate((u, v) => { const x = (u * 2 - 1) * 0.292, y = 0.03 - x * 0.62 + (0.5 - v) * 0.15; return [x, y, bow(x, y) + 0.0025]; }, { nu: 24, nv: 6, th: 0.002, rim: 0, col: (u, v, p) => { const w = nz2(p.x * 13, p.y * 3.5, 4); return mix(tl(p.x, p.y, p.z), wd(p.x, p.y, p.z), 0.8 * ss(0.35, 0.6, w + 0.3 * ss(0.85, 1, Math.abs(u * 2 - 1)))); } }, V3(0, 0, -5)));
      const rim = []; for (let i = 0; i <= 14; i++) rim.push(pt(0, i / 14)); for (let i = 1; i < 6; i++) rim.push(pt(i / 6, 1)); for (let i = 14; i >= 0; i--) rim.push(pt(1, i / 14)); for (let i = 9; i > 0; i--) rim.push(pt(i / 10, 0)); K.on('off', 'steel', tone(tube(rim.map((p) => [p[0], p[1], p[2] - 0.008]), 0.0125, 90, 6, true), steelDye(0x7e8084, 0.7)));
      const bs = lathe([[0.0, 0.055], [0.03, 0.05], [0.055, 0.034], [0.068, 0.01], [0.09, 0.006], [0.09, 0.0]].reverse(), 18); K.on('off', 'steel', tone(put(bs, 0, 0.13, bow(0, 0.13) + 0.004, PI / 2, 0, 0), steelDye(0x8a8c90, 0.6))); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; K.on('off', 'steel', rivet(V3(Math.cos(a) * 0.079, 0.13 + Math.sin(a) * 0.079, bow(Math.cos(a) * 0.079, 0.13) + 0.008), V3(0, 0, 1), 0.0065, 0xa09c92)); }
      for (const v of [0.12, 0.5, 0.86]) for (const e of [0.06, 0.94]) { const p = pt(e, v); K.on('off', 'steel', rivet(V3(p[0], p[1], p[2]), V3(0, 0, 1), 0.007, 0x9a968c)); }
      for (const x of [-0.09, 0.1]) K.on('off', 'hide', tone(tube([[x, 0.2, bow(x, 0.2) - 0.012], [x, 0.185, -0.1], [x, 0.13, -0.125], [x, 0.075, -0.1], [x, 0.06, bow(x, 0.06) - 0.012]], 0.0085, 16, 5), 0x4a3424)); }
    K.offOn = 'el1';
    // (its face stays square to the forearm behind it: the arm never comes through)
    K.hold = (f, p, o, dt, a0, a1) => { const fd = nrm(sub(a1.W, a1.E)); let n = nrm(QM.rot(QM.eul(0, 0, 0), p.SN)); n = sub(n, sc(fd, dot(n, fd))); n = nrm(n); let up = sub([0, 1, 0], sc(n, n[1])); if (hyp(up[0], up[1], up[2]) < 0.2) up = sub([0, 0, -1], sc(n, -n[2])); up = nrm(up); const X = cross(up, n), Q = QM.mul(QM.inv(a1.qe), QM.basis(X, up, n)), low = a1.E[1] + (a1.W[1] - a1.E[1]) * 0.586 + n[1] * 0.108 - up[1] * 0.13 - 0.53 * Math.abs(up[1]) - 0.31 * Math.abs(X[1]), mid = add([0, -0.17, 0], QM.rot(QM.inv(a1.qe), add([0, U.clamp(0.02 - low, 0, 0.45), 0], add(sc(n, 0.108), sc(up, -0.13))))); f.N.off.position.set(mid[0], mid[1], mid[2]); setQ(f.N.off, Q); f.sn = n; f.su = up; };
    const SR = { y: 0.875, b: 0.11, bt: -0.32, c: 0.07, t: 0.0, L: [-0.02, -0.25, 0.37], le: [0.95, -0.25, 0.1], lf: 0, LD: [0, 1, 0.1], SN: [0.12, 0.04, 1], R: [-0.32, -0.33, 0.06], RD: [-0.1, 0.88, 0.45], rf: 0, re: [-0.7, -0.5, -0.6], f0: [-0.18, -0.24, -0.6], f1: [0.1, 0.22, 0.1] };
    K.P = Object.assign(downWith({ SN: [0.35, 1, 0.2] }), {
      idle: pose({ L: [0.05, -0.36, 0.27], le: [0.95, -0.35, 0.0], lf: 0, LD: [0, 1, 0.1], SN: [0.45, 0.02, 1], R: [-0.3, -0.56, 0.08], RD: [-0.12, -0.3, 0.94], rf: 0, re: [-0.5, -0.2, -0.9], cr: 0.02 }),
      rest: pose({ L: [0.08, -0.4, 0.24], le: [0.95, -0.35, -0.05], lf: 0, LD: [0, 1, 0.1], SN: [0.6, 0.02, 1], R: [-0.24, -0.29, 0.19], RD: [-0.1, 0.55, -0.82], rf: 0, re: [-0.7, -0.7, 0.2], cr: -0.03, br: 0.03 }),
      ready: pose(SR), run: pose({ y: 0.87, b: 0.2, c: 0.05, L: [0.0, -0.31, 0.33], le: [0.95, -0.3, 0.0], lf: 0, LD: [0, 1, 0.1], SN: [0.3, 0.1, 1], R: [-0.31, -0.36, 0.1], RD: [-0.12, 0.8, 0.55], rf: 0, re: [-0.5, -0.5, -0.8] }),
      blow: [
        [[0, null], [0.17, pose(Object.assign({}, SR, { y: 0.89, pz: 0.04, b: 0.02, bt: -0.42, t: -0.25, c: 0, R: [-0.26, 0.09, 0.0], RD: [-0.12, 0.72, -0.68], rk: 0, L: [0.0, -0.22, 0.42], f0: [-0.18, -0.24, -0.6], f1: [0.1, 0.32, 0.1] })), 2], [0.3, pose(Object.assign({}, SR, { y: 0.84, pz: 0.14, b: 0.22, bt: -0.05, t: 0.25, c: 0.14, R: [-0.17, -0.2, 0.52], RD: [0.12, 0.16, 0.98], RK: [0, -1, 0], rk: 0.4, L: [0.14, -0.3, 0.27], SN: [0.75, 0.05, 1], f0: [-0.18, -0.24, -0.6], f1: [0.12, 0.4, 0.1] })), 1], [0.4, pose(Object.assign({}, SR, { y: 0.83, pz: 0.13, b: 0.27, bt: 0.05, t: 0.35, c: 0.18, R: [-0.05, -0.44, 0.42], RD: [0.3, -0.5, 0.8], RK: [0, -1, -0.2], rk: 0.4, L: [0.17, -0.3, 0.24], SN: [0.85, 0.05, 1], f0: [-0.18, -0.24, -0.6], f1: [0.12, 0.4, 0.1] })), 2], [0.8, null]],
        [[0, null], [0.18, pose(Object.assign({}, SR, { y: 0.88, pz: 0.0, bt: -0.55, t: -0.35, c: 0.02, R: [-0.42, -0.08, -0.06], RD: [-0.65, 0.55, -0.45], L: [-0.03, -0.22, 0.4], f1: [0.1, 0.3, 0.1] })), 2], [0.3, pose(Object.assign({}, SR, { y: 0.85, pz: 0.13, b: 0.15, bt: -0.05, t: 0.3, c: 0.1, R: [-0.13, -0.14, 0.53], RD: [-0.35, 0.25, 0.9], RK: [0.9, -0.1, 0.3], rk: 0.7, L: [0.15, -0.3, 0.26], SN: [0.8, 0.05, 1], f1: [0.12, 0.4, 0.1] })), 1], [0.4, pose(Object.assign({}, SR, { y: 0.85, pz: 0.12, b: 0.17, bt: 0.1, t: 0.5, c: 0.12, R: [0.14, -0.2, 0.42], RD: [0.55, 0.2, 0.8], RK: [0.8, -0.1, -0.5], rk: 0.6, L: [0.22, -0.32, 0.18], SN: [0.95, 0.05, 0.8], f1: [0.12, 0.4, 0.1] })), 2], [0.8, null]],
      ],
    });
  };

  // ---- the one with the staff: a long double-breasted overcoat with its collar up, spectacles, phials and a book at the belt; the
  // staff's head is wound with copper round a glass core
  TYPE.mage = (K) => {
    K.build = build({ at: [0.182, 0.448], fall: 0.045, C: BUILD.C.map(([y, a, b]) => [y, y > 0.3 && a < 0.9 ? a - 0.03 : a, b]) });
    const s = S(), COAT = 0x7a8290, ct = dye(COAT, { wear: 0.13, s: 3 }), BR = 0x58422e;
    limbs(K, { legs: 0x5c564e, boots: 0x4e3c2e, sleeve: COAT, sleeveG: 0.016, glove: 0x54402e, over: [COAT, -0.6], open: [false, true] });
    const lap = 0.075, fc = (x, y, z) => {
      const ax = Math.abs(x); let d = torso(s, x, y, z, 0.022) + 0.002 * Math.sin(y * 48 + 10 * x) * ss(0.22, 0.02, y);
      if (z > 0) d -= 0.006 * ss(lap + 0.004, lap - 0.004, x) * ss(-0.24, -0.12, x) * ss(0, 0.05, z);
      // (the lapels: folded back from the throat down to the breast, a notch under the collar)
      if (z > 0.02) { const e = 0.034 + 0.42 * (y - 0.32), w = 0.05 + 0.3 * (y - 0.32); d -= 0.009 * ss(0.3, 0.33, y) * ss(0.55, 0.52, y) * ss(e - 0.006, e + 0.002, ax) * ss(e + w + 0.004, e + w - 0.004, ax) * (1 - 0.9 * Math.exp(-(((y - 0.455 + 0.5 * (ax - 0.12)) / 0.006) ** 2)) * ss(0.08, 0.1, ax)); }
      const cr = hyp(x, (z + 0.012) * 0.92), vee = Math.max(ax - 0.028 - 0.34 * (y - 0.32), 0.3 - y, 0.03 - z); d = s.smax(d, -Math.min(vee, Math.max(cr - 0.07, 0.5 - y)) - 0.0, 0.006);
      return s.smin(d, Math.max(Math.abs(cr - 0.092) - 0.011, Math.abs(y - 0.525) - 0.018, 0.045 - (z < 0 ? 1 : ax)), 0.012);
    };
    K.on('chest', 'cloth', carve(fc, [-0.32, -0.1, -0.19], [0.32, 0.67, 0.2], 0.0152, (x, y, z, a, b) => { const c = ct(x, y, z, a, b); return z > 0.04 && Math.abs(x - lap) < 0.007 && y < 0.34 ? sc(c, 0.6) : c; }, { drop: (x, y, z) => y < -0.05, ao: 0.65 }));
    K.on('chest', 'cloth', plate((u, v) => { const a = 0.52 + (PI * 2 - 1.04) * u, f = ss(0.2, 0, Math.min(u, 1 - u)), r = 0.09 + 0.016 * v + 0.022 * v * v * f; return [Math.sin(a) * r * 1.03, 0.522 + v * (0.082 + 0.012 * f), Math.cos(a) * r - 0.012]; }, { nu: 34, nv: 5, th: 0.009, rim: 0.004, inner: 'full', col: (u, v, p) => sc(ct(p.x, p.y, p.z), v > 0.9 || u < 0.02 || u > 0.98 ? 0.72 : 1) }));
    // the shirt and the scarf in the opening
    { const sf = dye(0xa89a80, { wear: 0.16, s: 9 }); K.on('chest', 'cloth', carve((x, y, z) => s.smin(torso(s, x, y, z, 0.007), s.smin(s.tor(x, y, z, 0, 0.575, 0.006, 0, 1, 0.12, 0.062, 0.026), s.cone(x, y, z, 0.012, 0.55, 0.075, 0.02, 0.36, 0.115, 0.03, 0.034), 0.02) + 0.003 * Math.sin(x * 190 + y * 40), 0.012), [-0.12, 0.27, -0.09], [0.12, 0.63, 0.17], 0.0115, sf, { drop: (x, y, z) => z < 0.0 && y < 0.53 })); }
    for (let i = 0; i < 4; i++) for (const x of [lap - 0.018, -0.075]) { const q = onto(fc, V3(x * (1 + 0.08 * i), 0.02 + i * 0.085, 0.2)); K.on('chest', 'steel', tone(along(lathe([[0, 0.006], [0.006, 0.0055], [0.0105, 0.003], [0.012, 0], [0.011, -0.002]].reverse(), 10), q.p, q.n), 0xc8a258)); }
    // ---- the belt: three phials in loops, a pouch, the book hung by two straps
    const fb = (x, y, z) => hipsD(s, x, y, z, 0.034), wb = hug((x, y, z) => hipsD(s, x, y, z, 0.028), 0.07); K.on('body', 'cloth', carve((x, y, z) => hipsD(s, x, y, z, 0.018), [-0.25, -0.2, -0.18], [0.25, 0.16, 0.18], 0.018, ct, { drop: (x, y, z) => y < 0.03 })); K.on('body', 'hide', strap(fb, ring(0.21, 0.07, 14, -0.008), 0.04, 0.006, BR, { shut: true, n: 36 })); { const q = onto(fb, V3(0, 0.062, 0.2)); K.on('body', 'steel', buckle(q.p.addScaledVector(q.n, 0.007), q.n, V3(1, 0, 0), 0.052, 0.044, 0xb8a06a)); }
    [[-0.62, 0x5a8a62], [-0.95, 0x9a5a34], [-1.28, 0x8a9aa0]].forEach(([a, c], i) => {
      const x = Math.sin(a) * 0.234, z = Math.cos(a) * 0.188, k = lin(c), g = lathe([[0, -0.062], [0.018, -0.062], [0.0215, -0.055], [0.0215, 0.012], [0.017, 0.022], [0.0085, 0.028], [0.0085, 0.044], [0.011, 0.046], [0.011, 0.05]], 12);
      K.on('body', 'skin', put(tone(g, (px, y) => sc(k, y > 0.0 ? 1.25 : y > -0.012 ? 1.7 : 0.62)), x, 0.02, z, 0.06, a, 0), put(tone(cyl(0.0078, 0.0068, 0.016, 8), 0xa88a5e), x, 0.076, z, 0.06, a, 0)); K.on('body', 'hide', put(tone(lathe([[0.0222, -0.012], [0.0252, -0.01], [0.0252, 0.004], [0.0222, 0.006]], 12), dye(0x4a3424)), x, 0.01, z, 0.06, a, 0)); });
    { const cv = dye(0x7a3e2e, { wear: 0.3, s: 21 }), W = 0.135, H = 0.185, T = 0.042, L = [put(tone(box(T * 0.72, H * 0.95, W * 0.94, 0.004), (x, y, z) => sc(lin(0xc8b890), 0.85 + 0.25 * Math.sin(x * 2600))), 0, 0, 0.003), put(tone(box(0.0065, H, W, 0.003), cv), T / 2, 0, 0), put(tone(box(0.0065, H, W, 0.003), cv), -T / 2, 0, 0), put(tone(box(T + 0.006, H, 0.009, 0.004), cv), 0, 0, -W / 2)];
      const hw = []; for (const y of [-0.05, 0.05]) hw.push(tone(put(box(T + 0.014, 0.016, W + 0.012, 0.004), 0, y, 0.001), dye(0x3e2c1e))); for (const e of [-1, 1]) hw.push(tone(tube([[-0.012, 0.185, e * 0.035], [0.0, 0.12, e * 0.04], [0.004, 0.09, e * 0.03]], 0.006, 6, 5), 0x3e2c1e));
      const br = []; for (const [y, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) br.push(tone(put(box(0.0085, 0.028, 0.028, 0.003), T / 2 + 0.001, y * (H / 2 - 0.014), z * (W / 2 - 0.014)), 0xb8985a)); const pl = (g) => put(g, 0.247, -0.1, 0.03, 0, 0.12, 0.06); K.on('body', 'skin', ...L.map(pl)); K.on('body', 'hide', ...hw.map(pl)); K.on('body', 'steel', ...br.map(pl)); }
    armCloth(K, 0.016);
    // ---- the head: grey hair swept back, a trimmed beard, round spectacles
    const face = head(K, { f: 'b', skin: 0xb8927a, hair: 0x6a655e, beard: 0.45, bh: 0x7c766e, brow: 0x56504a, iris: 0x42545e, lift: 0.0002, age: 1 });
    hair(K, face, (x, y, z) => { const ax = Math.abs(x), a = Math.abs(Math.atan2(x, z + 0.015)), st = 0.0032 * Math.sin(x * 210 + 2 * Math.sin(z * 30)) * ss(0.12, 0.2, y) + 0.0024 * nz(x * 26, y * 9, z * 12); let d = s.ell(ax, y, z, 0, 0.146, -0.026, 0.1, 0.112, 0.121) + st; const hl = 0.214 - 0.066 * ss(0.4, 0.95, a) - 0.075 * ss(1.4, 1.8, a) - 0.05 * ss(1.9, 2.5, a); d = s.smax(d, hl - y, 0.008); d = s.smin(d, s.ell(ax, y, z, 0.02, 0.078, -0.096, 0.055, 0.045, 0.026) + st, 0.03); return s.smax(d, -s.ell(ax, y, z, 0.1, 0.108, 0.012, 0.022, 0.042, 0.03), 0.006); }, [-0.125, -0.01, -0.165], [0.125, 0.28, 0.11], 0x767068, 0.6);
    K.on('head', 'skin', carve((x, y, z) => { const ax = Math.abs(x), d = face(x, y, z) - 0.005 - 0.004 * ss(0.03, 0.0, y) - 0.0015 * nz(x * 60, y * 40, z * 60); return Math.max(d, s.smin(Math.max(ax - 0.03, y - 0.044), Math.max(ax - 0.034, Math.abs(y - 0.0705 + 0.25 * ax) - 0.0065), 0.006), 0.05 - z); }, [-0.05, -0.02, 0.04], [0.05, 0.09, 0.135], 0.0068, (x, y, z) => sc(lin(0x86807a), 0.85 + 0.3 * nz(x * 60, y * 28, z * 60)), { ao: 0.35 }));
    { const L = []; for (const e of [-1, 1]) { const g = new THREE.TorusGeometry(0.0195, 0.0019, 5, 22); put(g, e * 0.034, 0.1205, 0.1085, -0.05, e * 0.16, 0); L.push(g, tube([[e * 0.053, 0.123, 0.1035], [e * 0.078, 0.125, 0.074], [e * 0.0975, 0.124, 0.02], [e * 0.1, 0.112, -0.012]], 0.0016, 10, 4)); } L.push(tube([[-0.0155, 0.125, 0.111], [0, 0.1285, 0.1165], [0.0155, 0.125, 0.111]], 0.0019, 6, 4)); K.on('head', 'steel', ...L.map((g) => tone(g, 0xb09a68))); }
    // ---- the coat's long skirts, open down the front below the belt
    { const q = dye(COAT, { wear: 0.15, s: 6, dirt: 0.5, low: -0.68 }); K.cloths.push({ bone: 'body', n: 36, m: 10, mat: 'cloth', wide: 1.5, top: (u) => { const a = 0.05 + (PI * 2 - 0.1) * u; return wb(a); }, out: (u) => { const a = 0.05 + (PI * 2 - 0.1) * u; return [Math.sin(a), 0, Math.cos(a)]; }, len: () => 0.745, flare: 0.14, deep: 0.014, folds: 5, stiff: 0.3, col: (u, v) => sc(q(u * 3, -v * 0.72, v), v > 0.965 || u < 0.014 || u > 0.986 ? 0.62 : 1 - 0.1 * Math.cos(u * PI * 10)) }); }
    // ---- the staff: 1.75 m of ash, shod with iron
    K.on('wep', 'skin', tone(put(cyl(0.0152, 0.0165, 1.62, 9), 0, -0.29, 0), woodDye(0x8a6a48))); K.on('wep', 'hide', tone(lathe(Array.from({ length: 25 }, (_, i) => [0.0175 + (i % 2) * 0.0014, -0.13 + i / 24 * 0.25]), 9), dye(0x4a3424, { wear: 0.3 })));
    const ir = steelDye(0x6e7074, 0.5), cu = (x, y, z) => mix(sc(lin(0xc07a48), 0.9 + 0.2 * nz(x * 50, y * 30, z * 50)), lin(0x5a8a78), 0.4 * ss(0.2, 0.7, nz(x * 22, y * 22, z * 22)));
    K.on('wep', 'steel', tone(put(lathe([[0.0, -0.075], [0.007, -0.07], [0.0165, -0.02], [0.019, 0.05], [0.0175, 0.055]], 10), 0, -1.08, 0), ir), tone(put(lathe([[0.014, 0], [0.021, 0.004], [0.021, 0.05], [0.026, 0.056], [0.026, 0.064], [0.012, 0.07]], 12), 0, 0.38, 0), ir));
    { const c = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * PI * 2 * 9; c.push([Math.cos(a) * 0.02, 0.255 + i / 90 * 0.115, Math.sin(a) * 0.02]); } K.on('wep', 'steel', tone(tube(c, 0.0042, 190, 4), cu)); for (let k = 0; k < 4; k++) { const a = k / 4 * PI * 2, C = Math.cos(a), Z = Math.sin(a); K.on('wep', 'steel', tone(tube([[C * 0.018, 0.435, Z * 0.018], [C * 0.044, 0.475, Z * 0.044], [C * 0.047, 0.53, Z * 0.047], [C * 0.022, 0.585, Z * 0.022], [C * 0.006, 0.615, Z * 0.006]], 0.0046, 14, 5), k % 2 ? cu : ir)); }
      K.on('wep', 'skin', tone(put(lathe([[0, -0.052], [0.014, -0.05], [0.022, -0.03], [0.026, 0.0], [0.022, 0.03], [0.012, 0.05], [0, 0.054]], 14), 0, 0.51, 0), (x, y) => sc(lin(0xb8c4c4), 0.75 + 0.35 * ss(0.46, 0.56, y)))); }
    K.tip = [0, 0.625, 0]; K.len = 0.62;
    const MR = { y: 0.905, b: 0.05, bt: -0.25, c: 0.05, t: 0.0, R: [-0.24, -0.3, 0.4], RD: [0.14, 0.985, -0.03], rf: 0, re: [-0.8, -0.6, -0.3], L: [0.2, -0.24, 0.4], lf: 0.75, LD: [-0.4, 0.9, 0], le: [0.8, -0.6, -0.2], f0: [-0.15, -0.2, -0.5], f1: [0.12, 0.19, 0.1] };
    K.P = {
      idle: pose({ R: [-0.32, -0.36, 0.27], RD: [0.02, 1, 0.02], rf: 0, re: [-0.8, -0.5, -0.4], L: [0.27, -0.5, 0.1] }),
      rest: pose({ R: [-0.29, -0.36, 0.3], RD: [0.06, 1, -0.05], rf: 0, re: [-0.8, -0.5, -0.4], L: [0.17, -0.44, 0.17], lf: 0.5, le: [0.9, -0.3, -0.3], cr: -0.03, br: 0.03 }),
      ready: pose(MR), run: pose({ y: 0.875, b: 0.18, c: 0.05, R: [-0.34, -0.42, 0.14], RD: [0.16, 0.42, 0.89], rf: 0, re: [-0.5, -0.4, -0.9], L: [0.29, -0.36, 0.16] }),
      blow: [[[0, null], [0.24, pose(Object.assign({}, MR, { y: 0.92, b: -0.05, c: -0.07, t: -0.2, R: [-0.23, 0.13, 0.2], RD: [0.05, 0.97, -0.22], L: [0.2, -0.1, 0.42], hp: -0.1, re: [-0.9, 0.0, -0.2] })), 2], [0.33, pose(Object.assign({}, MR, { y: 0.92, b: -0.06, c: -0.08, t: -0.22, R: [-0.23, 0.15, 0.18], RD: [0.05, 0.96, -0.28], L: [0.2, -0.08, 0.42], hp: -0.1, re: [-0.9, 0.0, -0.2] }))], [0.42, pose(Object.assign({}, MR, { y: 0.87, pz: 0.07, b: 0.14, c: 0.1, t: 0.28, R: [-0.15, -0.1, 0.5], RD: [0.36, 0.38, 0.86], L: [0.27, -0.36, 0.12], f1: [0.12, 0.32, 0.1], aim: 0.7 })), 1], [0.6, pose(Object.assign({}, MR, { y: 0.875, pz: 0.06, b: 0.1, c: 0.06, t: 0.2, R: [-0.16, -0.08, 0.47], RD: [0.36, 0.44, 0.82], L: [0.26, -0.36, 0.14], f1: [0.12, 0.32, 0.1], aim: 0.7 })), 2], [1.0, null]]],
    };
  };

  // ---- the medic: a canvas field jacket and cap, a white band with a green cross on the left arm, a big bag of dressings slung at the
  // side, a pistol; a roll of bandage in the hands when there is a wound to see to
  TYPE.medic = (K) => {
    K.build = build({ at: [0.186, 0.452], fall: 0.035 });
    const s = S(), JK = 0xb8aa82, jk = dye(JK, { wear: 0.14, s: 5 }), BR = 0x6a4c32, BAG = 0x94865e;
    limbs(K, { legs: 0x756c58, boots: 0x6a4c34, sleeve: JK, sleeveG: 0.01, glove: 0xa07a5a, over: [JK, -0.13], noCuff: true, open: [false, false] });
    const fc = (x, y, z) => { const ax = Math.abs(x); let d = torso(s, x, y, z, 0.018) + 0.0024 * Math.sin(y * 55 + 9 * x + Math.sin(z * 25)) * ss(0.25, 0.02, y); if (z > 0) { d -= 0.004 * ss(0.022, 0.016, ax) * ss(0, 0.05, z); d -= 0.007 * ss(0.044, 0.048, ax) * ss(0.146, 0.142, ax) * ss(0.262, 0.268, y) * ss(0.382, 0.378, y) + 0.004 * ss(0.04, 0.044, ax) * ss(0.15, 0.146, ax) * ss(0.352, 0.356, y) * ss(0.392, 0.388, y); }
      const cr = hyp(x, z + 0.008), col = Math.max(Math.abs(cr - 0.086 - 0.22 * Math.max(0, 0.575 - y)) - 0.009, Math.abs(y - 0.555) - 0.032, 0.02 + 0.6 * (z - 0.06) - ax * 0.8); return s.smin(Math.max(d, -Math.max(cr - 0.068, 0.5 - y)), col, 0.01); };
    K.on('chest', 'cloth', carve(fc, [-0.31, -0.1, -0.18], [0.31, 0.62, 0.19], 0.0152, (x, y, z, a, b) => jk(x, y, z, a, b), { drop: (x, y, z) => y < -0.05, ao: 0.7 }));
    for (let i = 0; i < 5; i++) { const q = onto(fc, V3(0, 0.03 + i * 0.095, 0.2)); K.on('chest', 'skin', tone(along(cyl(0.0085, 0.0085, 0.004, 10), q.p, q.n), 0x5a4a34)); } for (const e of [-1, 1]) { const q = onto(fc, V3(e * 0.095, 0.366, 0.2)); K.on('chest', 'skin', tone(along(cyl(0.007, 0.007, 0.004, 9), q.p, q.n), 0x5a4a34)); }
    // scissors and a pencil in the left breast pocket
    { const q = onto(fc, V3(0.12, 0.39, 0.2)); K.on('chest', 'steel', ...[-1, 1].map((e) => tone(put(new THREE.TorusGeometry(0.0085, 0.0021, 5, 12), q.p.x + e * 0.0095, q.p.y + 0.02, q.p.z - 0.009, -0.2, 0.5, 0), 0xb0b2b4)), tone(put(box(0.006, 0.03, 0.003, 0.001), q.p.x, q.p.y - 0.004, q.p.z - 0.009, -0.2, 0.5, 0), 0xb0b2b4)); K.on('chest', 'skin', tone(put(cyl(0.0035, 0.0035, 0.06, 6), q.p.x - 0.03, q.p.y - 0.004, q.p.z - 0.006, -0.15, 0, 0.05), 0x9a6a3a)); }
    // ---- the bag: canvas edged with hide, a flap with the green cross on a white ground, rolled blanket under it; its strap from the right shoulder
    const GRN = 0x2c7a4a, WHT = 0xd8d2c2;
    { const W = 0.3, H = 0.25, T = 0.125, bg = dye(BAG, { wear: 0.18, s: 31 }), G1 = [], G2 = [], G3 = []; const fbx = (x, y, z) => s.box(x, y, z, 0, 0, 0, T / 2, H / 2, W / 2, 0.026) - 0.005 * Math.sin(y * 24) * Math.sin(z * 18 + 1); G1.push(carve(fbx, [-T / 2 - 0.03, -H / 2 - 0.03, -W / 2 - 0.03], [T / 2 + 0.03, H / 2 + 0.03, W / 2 + 0.03], 0.0155, bg, { ao: 0.2 }));
      const fl = (u, v) => { const z = (u - 0.5) * (W + 0.006), t = v * 0.26, r = 0.03, a = Math.min(1, t / 0.09); return t < 0.09 ? [-T / 2 + 0.012 + a * (T - 0.01), H / 2 + 0.007 + 0.004 * Math.sin(a * PI), z] : [T / 2 + 0.0085 + 0.004 * Math.sin((t - 0.09) * 14), H / 2 + 0.007 - (t - 0.09) - r * 0 - 0.012 * (1 - Math.abs(u * 2 - 1) ** 6) * ss(0.2, 0.26, t), z]; };
      G1.push(plate(fl, { nu: 14, nv: 12, th: 0.005, col: (u, v, p) => sc(bg(p.x + 4, p.y, p.z), v > 0.94 || u < 0.03 || u > 0.97 ? 0.62 : 1.06) }, V3(0, 0, 0)));
      const dsk = (r, x, col, n) => { const g = cyl(r, r, 0.003, n); put(g, 0, 0, 0, 0, 0, PI / 2); return tone(put(g, x, 0.018, 0), col); }; G1.push(dsk(0.055, T / 2 + 0.0165, WHT, 26)); for (const [a, b] of [[0.026, 0.082], [0.082, 0.026]]) G1.push(tone(put(box(0.003, a, b, 0.001), T / 2 + 0.0188, 0.018, 0), GRN));
      for (const z of [-0.095, 0.095]) { G2.push(tone(put(box(0.006, 0.17, 0.022, 0.002), T / 2 + 0.013, -0.02, z), dye(BR))); G3.push(buckle(V3(T / 2 + 0.017, -0.055, z), V3(1, 0, 0), V3(0, 1, 0), 0.03, 0.026)); }
      const rl = (() => { const g = lathe([[0, -0.17], [0.03, -0.17], [0.043, -0.165], [0.046, -0.1], [0.044, 0], [0.046, 0.1], [0.043, 0.165], [0.03, 0.17], [0, 0.17]], 14); put(g, 0, -H / 2 - 0.045, 0, PI / 2, 0, 0); return tone(g, (x, y, z) => { const e = Math.abs(z) > 0.164, r = hyp(x, y + H / 2 + 0.045), c = lin(0x8a6e5c); return sc(c, e ? 0.75 + 0.35 * Math.sin(r * 420) : 0.95 + 0.12 * Math.sin(z * 60)); }); })(); G1.push(rl); for (const z of [-0.09, 0.09]) G2.push(tone(put(new THREE.TorusGeometry(0.0475, 0.006, 5, 18), 0, -H / 2 - 0.045, z), 0x4a3424));
      const pl = (g) => put(g, 0.265, -0.045, 0.012, 0, 0.08, 0.05); K.on('body', 'cloth', ...G1.map(pl)); K.on('body', 'hide', ...G2.map(pl)); K.on('body', 'steel', ...G3.map(pl)); }
    const f2 = (x, y, z) => s.smin(torso(s, x, y, z, 0.0235), s.box(x, y, z, 0.262, -0.165, 0.012, 0.064, 0.128, 0.152, 0.02), 0.05); K.on('chest', 'hide', strap(f2, [[0.285, -0.12, 0.18], [0.265, -0.04, 0.16], [0.17, 0.08, 0.17], [0.05, 0.25, 0.2], [-0.07, 0.42, 0.2], [-0.14, 0.52, 0.08], [-0.145, 0.55, 0.0], [-0.13, 0.5, -0.14], [-0.03, 0.35, -0.2], [0.08, 0.18, -0.2], [0.2, 0.04, -0.17], [0.27, -0.04, -0.14], [0.29, -0.12, -0.145]], 0.044, 0.005, dye(BR, { wear: 0.2 }), { n: 60, lift: 0.001 })); { const q = onto(f2, V3(-0.01, 0.335, 0.2)); K.on('chest', 'steel', buckle(q.p.addScaledVector(q.n, 0.006), q.n, V3(-1, 1.35, 0), 0.054, 0.04, 0xb8a06a)); }
    // the belt, the holster on the right thigh's side
    const fb = (x, y, z) => hipsD(s, x, y, z, 0.026), wb = hug((x, y, z) => hipsD(s, x, y, z, 0.02), 0.07); K.on('body', 'cloth', carve((x, y, z) => hipsD(s, x, y, z, 0.013), [-0.24, -0.2, -0.17], [0.24, 0.15, 0.17], 0.018, jk, { drop: (x, y, z) => y < 0.03 })); K.on('body', 'hide', strap(fb, ring(0.2, 0.07, 14, -0.008), 0.038, 0.006, BR, { shut: true, n: 34 }), put(tone(box(0.042, 0.15, 0.062, 0.014), dye(0x5a4028, { wear: 0.25 })), -0.232, -0.03, 0.02, 0.12, 0, -0.12)); { const q = onto(fb, V3(0, 0.062, 0.2)); K.on('body', 'steel', buckle(q.p.addScaledVector(q.n, 0.007), q.n, V3(1, 0, 0), 0.05, 0.042)); }
    armCloth(K, 0.01);
    // the medic's band: white, the cross on its outer side
    { const f = (x, y, z) => s.smax(upperArm(s, x, y, z, 0.0165 + 0.0015 * Math.sin(y * 210)), Math.abs(y + 0.15) - 0.045, 0.004), w = dye(WHT, { wear: 0.1, s: 7 }); K.on('sh1', 'cloth', carve(f, [-0.1, -0.21, -0.1], [0.1, -0.09, 0.1], 0.0088, w, { ao: 0.4 })); const q = onto(f, V3(0.12, -0.15, 0.012)); for (const [a, b] of [[0.018, 0.058], [0.058, 0.018]]) { const g = plate((u, v) => { const an = (u - 0.5) * a / 0.07, y = -0.15 + (0.5 - v) * b, p = onto(f, V3(Math.cos(an) * 0.12, y, Math.sin(an) * 0.12)).p; return [p.x + 0.002 * Math.cos(an), y, p.z + 0.002 * Math.sin(an)]; }, { nu: 6, nv: 4, th: 0.0015, rim: 0, col: () => lin(GRN) }); K.on('sh1', 'cloth', g); } }
    // ---- the head: hair tied at the nape under a soft cap, a cloth mask pulled down round the neck
    const face = head(K, { f: 'b', skin: 0xc09a80, hair: 0x5a3a26, beard: 0, iris: 0x5a4a2e, lift: 0.0012 });
    hair(K, face, (x, y, z) => { const ax = Math.abs(x), a = Math.abs(Math.atan2(x, z + 0.015)), st = 0.002 * Math.sin(Math.atan2(x, z) * 34 + y * 26) + 0.0016 * nz(x * 24, y * 12, z * 24); let d = s.ell(ax, y, z, 0, 0.142, -0.02, 0.1, 0.108, 0.115) + st; const hl = 0.19 - 0.075 * ss(0.75, 1.15, a) - 0.05 * ss(1.35, 1.8, a) - 0.03 * ss(1.9, 2.5, a); d = s.smax(d, hl - y, 0.007); d = s.smax(d, y - 0.215, 0.01); d = s.smin(d, s.smin(s.ell(x, y, z, 0, 0.075, -0.142, 0.03, 0.034, 0.03), s.cone(x, y, z, 0.0, 0.07, -0.142, 0.008, -0.065, -0.138, 0.024, 0.011), 0.014) + 0.0016 * Math.sin(Math.atan2(x, z + 0.142) * 9), 0.012); return s.smax(d, -s.ell(ax, y, z, 0.1, 0.108, 0.012, 0.022, 0.042, 0.03), 0.006); }, [-0.12, -0.09, -0.19], [0.12, 0.235, 0.115], 0x6a4830, 0);
    { const c = dye(JK, { wear: 0.16, s: 41 }), cap = (x, y, z) => { const yy = y - 0.16 * z * 0.6; let d = s.smax(s.ell(x, y, z, 0, 0.205, -0.02, 0.119, 0.062, 0.13), 0.186 - yy - 0.02, 0.008); d = s.smin(d, Math.max(s.ell(x, y, z, 0, 0.17, -0.014, 0.112, 0.11, 0.121), Math.abs(yy - 0.187) - 0.019), 0.008); d += 0.003 * Math.sin(Math.atan2(x, z) * 7) * ss(0.2, 0.25, y); return s.smin(d, Math.max(s.ell(x, y, z, 0, 0.183, 0.1, 0.075, 0.02, 0.062), Math.abs(y - 0.183 + 0.28 * (z - 0.1) + 3 * x * x) - 0.0065, 0.07 - z), 0.006); };
      K.on('head', 'cloth', carve(cap, [-0.14, 0.13, -0.165], [0.14, 0.285, 0.18], 0.0098, (x, y, z, a, b) => sc(c(x, y, z, a, b), Math.abs(y - 0.096 * z - 0.206) < 0.0035 ? 0.62 : 1), { ao: 0.5, drop: (x, y, z) => face(x, y, z) < -0.012 }));
      K.on('head', 'cloth', carve((x, y, z) => s.smax(s.smin(s.tor(x, y, z, 0, -0.004, 0.018, 0, 1, 0.35, 0.074, 0.02), s.ell(x, y, z, 0, -0.006, 0.09, 0.045, 0.03, 0.02), 0.02) + 0.0028 * Math.sin(y * 170), -0.05 - y, 0.004), [-0.11, -0.06, -0.09], [0.11, 0.06, 0.13], 0.0092, dye(0xc8c2b2, { wear: 0.12, s: 43 }), { ao: 0.6 })); }
    { const q = dye(JK, { wear: 0.16, s: 8, dirt: 0.35, low: -0.2 }); K.cloths.push({ bone: 'body', n: 28, m: 4, mat: 'cloth', wide: 1.2, top: (u) => { const a = 0.05 + (PI * 2 - 0.1) * u; return wb(a); }, out: (u) => { const a = 0.05 + (PI * 2 - 0.1) * u; return [Math.sin(a), 0, Math.cos(a)]; }, len: () => 0.22, flare: 0.2, deep: 0.005, folds: 5, stiff: 0.5, col: (u, v) => sc(q(u * 3, -v * 0.2, v), v > 0.88 ? 0.64 : 1) }); }
    // ---- the pistol: blued steel worn bright at the edges, walnut on the grip
    const bl = steelDye(0x4e5258, 0.25), ed = (g) => tone(g, bl);
    K.on('wep', 'steel', ed(put(box(0.0265, 0.034, 0.192, 0.004), 0, 0.066, 0.052)), ed(put(box(0.023, 0.026, 0.142, 0.003), 0, 0.038, 0.048)), ed(put(cyl(0.0085, 0.0085, 0.022, 12), 0, 0.066, 0.155, PI / 2, 0, 0)), tone(put(cyl(0.0052, 0.0052, 0.0225, 10), 0, 0.066, 0.1555, PI / 2, 0, 0), 0x0a0a0a), ed(put(box(0.005, 0.009, 0.008, 0.001), 0, 0.087, 0.138)), ed(put(box(0.017, 0.009, 0.009, 0.002), 0, 0.087, -0.032)), ed(put(box(0.009, 0.02, 0.013, 0.003), 0, 0.066, -0.05, 0.5, 0, 0)), ed(tube([[0, 0.028, 0.075], [0, 0.0, 0.072], [0, -0.006, 0.05], [0, 0.002, 0.03], [0, 0.026, 0.024]], 0.0032, 14, 5)), ed(put(box(0.0045, 0.022, 0.006, 0.002), 0, 0.014, 0.05, -0.2, 0, 0)));
    for (let i = 0; i < 6; i++) for (const e of [-1, 1]) K.on('wep', 'steel', tone(put(box(0.0015, 0.024, 0.0028, 0.0005), e * 0.0136, 0.066, -0.034 + i * 0.0058), 0x24262a)); K.on('wep', 'steel', ed(put(box(0.0235, 0.1, 0.044, 0.006), 0, -0.012, -0.012, 0.22, 0, 0))); for (const e of [-1, 1]) K.on('wep', 'skin', tone(put(box(0.006, 0.078, 0.038, 0.0025), e * 0.0125, -0.016, -0.013, 0.22, 0, 0), woodDye(0x7a4a2c)));
    K.tip = [0, 0.066, 0.172]; K.eject = [-0.014, 0.075, 0.03];
    // ---- the roll of bandage (`off`): out only while it is used, its loose end between the hands
    K.on('off', 'cloth', tone(put(lathe([[0.007, -0.03], [0.027, -0.03], [0.03, -0.027], [0.03, 0.027], [0.027, 0.03], [0.007, 0.03]], 16), 0, 0, 0), (x, y, z) => sc(lin(WHT), Math.abs(y) > 0.0265 ? 0.72 + 0.3 * Math.sin(hyp(x, z) * 1500) : 0.95 + 0.06 * Math.sin(Math.atan2(x, z) * 8))));
    K.on('off', 'cloth', plate((u, v) => [0.03 * (1 - v) + 0.0 * v - 0.24 * v, (u - 0.5) * 0.052, -0.004 + 0.03 * Math.sin(v * PI) - 0.02 * v], { nu: 2, nv: 10, th: 0.0015, rim: 0, col: (u, v) => sc(lin(WHT), 0.92 + 0.06 * Math.sin(v * 20)) }, V3(0, 0, 5)));
    K.hold = (f, p, o, dt, a0, a1) => { const out = p.tk > 0.5, A = f.N.off; f.N.wep.visible = !(p.tk > 0.05); A.visible = out; if (!out) return; const d = nrm(sub(a0.G, a1.G)), z = nrm(cross(d, [0, 1, 0.2])), y = cross(z, sc(d, -1)); const at = add(a1.G, sc(y, 0.012)); A.position.set(at[0], at[1], at[2]); setQ(A, QM.basis(sc(d, -1), y, z)); };
    const AIM = { bt: -0.15, t: 0.0, b: 0.07, c: 0.05, y: 0.9, R: [-0.05, 0.03, 0.56], RD: [0, 1, 0], RK: [0.02, 0, 1], rk: 1, rf: 0, re: [-0.7, -0.6, 0], L: [0.025, -0.02, 0.555], LD: [-0.35, 0.95, 0.05], LK: [-0.45, 0.05, 0.9], lk: 1, lf: 0, le: [0.8, -0.6, 0], f0: [-0.15, -0.17, -0.45], f1: [0.12, 0.16, 0.08], aim: 1 };
    const LOW = Object.assign({}, AIM, { R: [-0.06, -0.27, 0.42], RK: [0.1, -0.35, 0.9], RD: [0, 0.93, 0.36], L: [0.02, -0.315, 0.41], LK: [-0.45, -0.25, 0.85], aim: 0 });
    const TD = { y: 0.87, b: 0.14, c: 0.16, hp: 0.4, R: [-0.09, -0.3, 0.38], RD: [0.3, 0.9, 0.1], rk: 0, rf: 0, L: [0.11, -0.27, 0.38], LD: [-0.1, 0.98, 0.1], lf: 0, tk: 1, aim: 0, f0: [-0.15, -0.1, -0.35], f1: [0.12, 0.14, 0.08] };
    const turn = (a, o) => pose(Object.assign({}, TD, { R: [-0.09 + 0.05 * Math.cos(a), -0.29 + 0.06 * Math.sin(a), 0.38 + 0.04 * Math.sin(a)], L: [0.12, -0.27 - 0.03 * Math.sin(a), 0.38 - 0.03 * Math.cos(a)] }, o));
    K.P = {
      idle: pose({ R: [-0.28, -0.55, 0.12], RK: [0, -0.75, 0.65], rk: 0.5, RD: [0, 0.4, 0.9], rf: 0, re: [-0.5, -0.2, -0.9], L: [0.33, -0.44, 0.2], lf: 0.2, le: [0.9, -0.3, -0.3] }),
      rest: pose({ R: [-0.28, -0.55, 0.1], RK: [0, -0.8, 0.6], rk: 0.5, RD: [0, 0.4, 0.9], rf: 0, re: [-0.5, -0.2, -0.9], L: [0.31, -0.42, 0.18], lf: 0.2, le: [0.9, -0.3, -0.3], cr: 0.03, br: -0.03 }),
      ready: pose(LOW), run: pose({ y: 0.875, b: 0.2, c: 0.05, R: [-0.27, -0.34, 0.2], RK: [0, 0.5, 0.85], RD: [0, 0.85, -0.5], rk: 0.6, rf: 0, re: [-0.5, -0.5, -0.8], L: [0.33, -0.38, 0.18] }),
      blow: [[[0, null], [0.19, pose(AIM), 2], [0.26, pose(AIM)], [0.3, pose(Object.assign({}, AIM, { R: [-0.05, 0.075, 0.5], RK: [0.02, 0.32, 0.95], RD: [0, 0.95, -0.32], L: [0.03, 0.02, 0.5], c: -0.02 })), 2], [0.42, pose(AIM)], [0.7, null]]],
      tend: [[0, null], [0.16, pose(Object.assign({}, TD, { R: [-0.24, -0.5, 0.06], L: [0.3, -0.46, 0.0], tk: 0.3, rf: 0, hp: 0.5, hy: 0.5 }))], [0.3, turn(0, { tk: 1 })], [0.42, turn(1.6)], [0.54, turn(3.1)], [0.66, turn(4.7)], [0.78, turn(6.28)], [0.9, turn(7.9)], [1.02, turn(9.4)], [1.18, pose(Object.assign({}, TD, { R: [-0.26, -0.42, 0.2], L: [0.28, -0.42, 0.12], tk: 0.2 }))], [1.32, null]],
    };
  };

  // ---- the captain of the hall (rooms2.js R2.setup_merc): an old mercenary at a desk's work - a waistcoat over a shirt with its sleeves
  // turned up, a ledger on his arm and a pen
  TYPE.captain = (K) => {
    K.build = build({ at: [0.187, 0.453], S: BUILD.S.map(([y, a, b]) => [y, a - 0.06, b - 0.06]) });
    const s = S(), SH = 0xc4b99c, VE = 0x6e4a34, sh = dye(SH, { wear: 0.1, s: 5 }), ve = dye(VE, { wear: 0.2, s: 9 }), SKN = 0xa87c62, BR = 0x4a3524;
    limbs(K, { legs: 0x5a5148, boots: 0x54402e, sleeve: SH, sleeveG: 0.018, foldK: 0.0045, bare: true, glove: SKN, gS: 'skin', noCuff: true, over: [0x5a5148, 0.0], open: [false, false] });
    const vee = (x, y, z) => Math.max(Math.abs(x) - 0.012 - 0.36 * (y - 0.28), 0.26 - y, 0.02 - z), fv = (x, y, z) => { const ax = Math.abs(x), hole = Math.min(s.ell(ax, y, z, 0.275, 0.45, 0, 0.1, 0.17, 0.2), s.ell(ax, y, z, 0, 0.62, 0.0, 0.1, 0.12, 0.16), vee(x, y, z)); let d = torso(s, x, y, z, 0.019 + 0.02 * ss(0.2, 0.02, y) * ss(0, 0.1, z)); if (z > 0) d -= 0.004 * ss(0.026, 0.02, x) * ss(-0.2, -0.1, x) * ss(0, 0.05, z); return s.smax(d, -hole, 0.005); };
    K.on('chest', 'cloth', carve((x, y, z) => { let d = torso(s, x, y, z, 0.009) + 0.002 * Math.sin(y * 60 + 12 * x); const cr = hyp(x, z + 0.006), col = Math.max(Math.abs(cr - 0.078 - 0.2 * Math.max(0, 0.585 - y)) - 0.0075, Math.abs(y - 0.565) - 0.026, 0.016 + 0.5 * (z - 0.05) - Math.abs(x) * 0.8); d = Math.max(d, -Math.max(cr - 0.066, 0.52 - y), -Math.max(Math.abs(x) - 0.011 - 0.2 * (y - 0.42), 0.4 - y, 0.03 - z)); return s.smin(d, col, 0.008); }, [-0.31, 0.2, -0.17], [0.31, 0.62, 0.17], 0.0152, sh, {}), carve(fv, [-0.27, -0.12, -0.19], [0.27, 0.6, 0.2], 0.0152, (x, y, z, a, b) => { const c = ve(x, y, z, a, b); return z > 0.04 && Math.abs(x - 0.023) < 0.006 ? sc(c, 0.55) : z > 0.04 && Math.abs(Math.abs(x) - 0.105) < 0.04 && Math.abs(y - 0.1) < 0.005 ? sc(c, 0.5) : c; }, { drop: (x, y, z) => y < -0.08 }));
    for (let i = 0; i < 5; i++) { const q = onto(fv, V3(0.004, 0.01 + i * 0.055, 0.2)); K.on('chest', 'steel', tone(along(put(ball(1, 8), 0, 0, 0, 0, 0, 0, 0.0085, 0.0045, 0.0085), q.p, q.n), 0xb89a5a)); } K.on('chest', 'steel', tone(tube([[0.004, 0.12, 0.158], [0.04, 0.088, 0.162], [0.075, 0.092, 0.155], [0.1, 0.105, 0.143]], 0.0024, 16, 4), 0xb89a5a));
    // the sleeves turned up over the elbow, the forearms bare; an old scar down the right one
    { const rl = carve((x, y, z) => s.smin(foreArm(s, x, y, z, 0.013) + Math.max(0, -0.03 - y) * 3, s.tor(x, y, z, 0, -0.035, 0.002, 0, 1, 0, 0.056, 0.0145), 0.008), [-0.09, -0.065, -0.09], [0.09, 0.07, 0.09], 0.0115, sh, { ao: 0.6 }), sk = lin(SKN), ar = (sc1) => carve((x, y, z) => foreArm(s, x, y, z, 0.001) + 0.002 * nz(x * 9, y * 5, z * 9), [-0.07, -0.31, -0.07], [0.07, 0.0, 0.07], 0.0105, (x, y, z) => { const c = sc(sk, 0.94 + 0.08 * nz(x * 40, y * 20, z * 40)); return sc1 && Math.abs(x - 0.02 - 0.03 * (y + 0.15)) < 0.004 && z > 0 && Math.abs(y + 0.15) < 0.07 ? [c[0] * 1.15, c[1] * 0.95, c[2] * 0.92] : c; }, { ao: 0.2 }); K.both('el', 'cloth', rl); K.on('el1', 'skin', ar(false)); K.on('el0', 'skin', mirror(ar(true))); }
    const fb = (x, y, z) => hipsD(s, x, y, z, 0.022), tr = dye(0x5a5148, { wear: 0.12 }); K.on('body', 'cloth', carve((x, y, z) => hipsD(s, x, y, z, 0.01), [-0.24, -0.2, -0.17], [0.24, 0.14, 0.17], 0.017, tr, { drop: (x, y, z) => y < -0.13 })); K.on('body', 'hide', strap(fb, ring(0.2, 0.05, 14, -0.008), 0.04, 0.006, BR, { shut: true, n: 34 }), put(tone(box(0.075, 0.085, 0.045, 0.014), dye(0x6a4a30, { wear: 0.25 })), 0.158, 0.0, 0.112, 0, 0.75, 0)); { const q = onto(fb, V3(0, 0.042, 0.2)); K.on('body', 'steel', buckle(q.p.addScaledVector(q.n, 0.007), q.n, V3(1, 0, 0), 0.054, 0.046, 0xb8a06a)); }
    // a ring of keys
    { const L = [put(new THREE.TorusGeometry(0.026, 0.0024, 5, 18), -0.2, -0.045, 0.075, 0, -0.9, 0)]; for (let i = 0; i < 3; i++) L.push(put(box(0.0045, 0.062, 0.006, 0.001), -0.2 + (i - 1) * 0.008, -0.1, 0.078 + (i - 1) * 0.008, 0.1 * (i - 1), -0.9, 0.12 * (i - 1)), put(box(0.004, 0.012, 0.016, 0.001), -0.2 + (i - 1) * 0.012, -0.125, 0.084 + (i - 1) * 0.008, 0, -0.9, 0)); K.on('body', 'steel', ...L.map((g) => tone(g, 0x9a8c6a))); }
    // ---- the head: a grey beard cut square, the hair cropped and thin, a scar through the left brow to the cheek
    const face = head(K, { f: 'a', skin: SKN, hair: 0x7a746c, beard: 0.8, bh: 0x8a847c, brow: 0x6e685f, iris: 0x4a5a5e, lift: -0.0022, age: 1.2, marks: (x, y, z, c) => { const t = (0.172 - y) / 0.1, sx = 0.05 + 0.012 * t; if (t > 0 && t < 1 && z > 0.03) c = mix(c, [c[0] * 1.2, c[1] * 0.92, c[2] * 0.88], ss(0.0034, 0.001, Math.abs(x - sx)) * 0.85); const hl = 0.196 + 0.012 * Math.cos(x * 30); return mix(c, lin(0x8a847c), 0.55 * ss(hl, hl + 0.012, y + 0.6 * Math.max(0, 0.02 - z))); } });
    K.on('head', 'skin', carve(face, [-0.11, -0.08, -0.13], [0.11, 0.115, -0.02], 0.0095, (x, y, z) => sc(lin(SKN), 0.93 + 0.08 * nz(x * 30, y * 30, z * 30)), { ao: 0.4, drop: (x, y, z) => z > -0.046 || y > 0.1 }));
    hair(K, face, (x, y, z) => { const ax = Math.abs(x), a = Math.abs(Math.atan2(x, z + 0.015)); let d = s.ell(ax, y, z, 0, 0.142, -0.018, 0.0985, 0.1075, 0.1145) + 0.0015 * nz(x * 40, y * 40, z * 40); const hl = 0.21 - 0.06 * ss(0.5, 1.0, a) - 0.075 * ss(1.4, 1.8, a) - 0.02 * ss(1.9, 2.5, a); d = s.smax(d, hl - y, 0.004); return s.smax(d, -s.ell(ax, y, z, 0.1, 0.108, 0.012, 0.022, 0.042, 0.03), 0.006); }, [-0.12, 0.03, -0.145], [0.12, 0.265, 0.1], 0x827c74, 0.5);
    K.on('head', 'skin', carve((x, y, z) => { const ax = Math.abs(x), top = 0.068 + 0.6 * Math.max(0, ax - 0.028), d = face(x, y, z) - 0.0085 * ss(top, top - 0.022, y) - 0.013 * ss(0.035, -0.01, y) * ss(0.02, 0.07, z) - 0.002 * nz(x * 50, y * 26, z * 50); return Math.max(s.smin(Math.max(d, y - top), s.cap(ax, y, z, 0, 0.0755, 0.114, 0.036, 0.062, 0.098, 0.0085), 0.004), -0.012 - z, -0.04 - y, -(Math.max(Math.abs(y - 0.0535) - 0.007, ax - 0.02, 0.09 - z))); }, [-0.1, -0.05, -0.02], [0.1, 0.12, 0.145], 0.0082, (x, y, z) => sc(mix(lin(0x8a847c), lin(0x5a544e), 0.5 + 0.5 * nz(x * 24, y * 12, z * 24)), 0.95), { ao: 0.45, drop: (x, y, z) => face(x, y, z) < -0.004 }));
    // ---- the ledger (`off`, lying open along the left forearm) and the pen
    { const W = 0.19, H = 0.27, cv = dye(0x8a5a38, { wear: 0.3, s: 3 }), pg = (e) => plate((u, v) => { const x = e * (0.004 + u * (W - 0.012)); return [x, 0.006 + 0.014 * Math.sin(Math.min(1, u * 1.6) * PI * 0.75) * (1 - 0.35 * u), (v - 0.5) * (H - 0.012)]; }, { nu: 9, nv: 22, th: 0.012, rim: 0, col: (u, v) => sc(lin(0xcfc3a2), (u > 0.12 && u < 0.92 && v > 0.08 && v < (e < 0 ? 0.92 : 0.6) && Math.floor(v * 22) % 2 ? 0.62 : 1)) }, V3(0, -5, 0)); K.on('off', 'skin', pg(1), pg(-1)); K.on('off', 'hide', tone(put(box(W * 2 + 0.01, 0.006, H + 0.01, 0.002), 0, -0.006, 0), cv)); }
    K.on('wep', 'skin', put(tone(cyl(0.0032, 0.0022, 0.135, 7), 0x2a2420), 0, 0.0, 0.0), put(tone(lathe([[0.0001, -0.02], [0.0024, 0], [0.0032, 0.004]], 7), 0xb89a5a), 0, -0.068, 0)); K.tip = [0, -0.088, 0];
    // (the book lies on the left forearm, tipped to his eyes; the pen's point goes along its lines, and rests when he looks up)
    const FR = [0, 0.86, -0.51]; let BQ = null; const at = (a1) => add(a1.W, [-0.05, 0.062, 0.035]);
    K.follow = (f, p, a1, G0, D0) => { if (!BQ) BQ = QM.basis([1, 0, 0], nrm(FR), cross([1, 0, 0], nrm(FR))); const t = (f.wt = (f.wt || 0) + (f.dw || 0)), row = Math.floor(t / 2.6), k = (t / 2.6) % 1, e = ss(0, 0.86, k) - ss(0.88, 1, k), up = 0.012 * ss(0.86, 0.9, k) * ss(1, 0.96, k) + 0.03 * f.rd; return add(add(at(a1), QM.rot(BQ, [-0.165 + 0.13 * e + 0.002 * Math.sin(t * 19), 0.021 + up + 0.0015 * Math.sin(t * 27), 0.085 - 0.021 * (row % 8) + 0.0035 * Math.sin(t * 23)])), sc(D0, 0.088)); };
    K.hold = (f, p, o, dt, a0, a1) => { f.dw = dt * (1 - ss(0.1, 0.5, f.rd)); const q = at(a1); f.N.off.position.set(q[0], q[1], q[2]); setQ(f.N.off, BQ); };
    const WR = (h) => pose({ y: 0.935, b: 0.02, c: 0.07, L: [0.06, -0.34, 0.27], lf: 0, LD: [-0.75, 0.25, 0.6], LK: [-0.9, 0.1, 0.4], lk: 0.3, le: [0.6, -0.5, -0.2], R: [-0.1, -0.2, 0.3], RD: [-0.3, 0.8, -0.5], RK: [0.6, -0.3, 0.7], rf: 0, rk: 0.5, re: [-0.6, -0.6, -0.2], hp: h, f0: [-0.13, -0.03, -0.3], f1: [0.13, 0.05, 0.2] });
    K.P = { idle: WR(0.5), ready: WR(0), run: WR(0.3), rest: null, blow: [[[0, null], [1, null]]] };
  };

  // (the tools of all this, for the people of the rooms: keepfigs.js)
  MF.T = { V3, ss, mix, lin, nz, nz2, mat, MATS, carve, carveG, dye, tone, put, along, box, cyl, ball, lathe, tube, onto, strap, plate, buckle, rivet, same, WHITE, tint, cat, mirror, upperArm, foreArm, thigh, shin, bootD, handG, GRIP, add, sub, sc, dot, cross, nrm, reach, setQ, slerp, pose, blend, along2, Figure, KIT, KEYS, lids, loft, steelDye, woodDye, ring, oval, hug, hung, BODY, build, drawn, settle };

  // ==== what the game asks of it =====================================================================================================
  // a body to put beside a foe's own (enemies.js buildModel): { group, hulls (its outline for an ally's mark: rooms2.js allyFx), fig, tagY
  // and tagD: how high its name stands, up and down }. animate: as the keeper of a room (areas.js) - he writes, and looks up at who comes
  // near, turning to them himself (turns)
  MF.model = function (type) {
    const f = MF.build(type); let t0 = 0, yaw = 0, began = false;
    return { group: f.group, hulls: f.hulls, fig: f, type: f.type, tagY: 2.42, tagD: 1.15, turns: true,
      animate(o) {
        const P = G.player, g = f.group.position, dt = U.clamp(o.t - t0, 0, 0.05), dx = P.pos.x - g.x, dz = P.pos.z - g.z, l = hyp(dx, dz), near = l < 5.5 && Math.abs(P.pos.y - g.y) < 3; t0 = o.t;
        if (!began) { began = true; yaw = Math.atan2(dx, dz); } else if (near) yaw += U.wrapAngle(Math.atan2(dx, dz) - yaw) * Math.min(1, dt * 3);
        f.step(dt, { pos: g, yaw, foe: near ? (f._eye || (f._eye = V3(0, 0, 0))).set(P.pos.x, P.pos.y + 1.55, P.pos.z) : null });
      } };
  };
  // what is seen and heard as a blow lands, on every screen (what it does is its owner's: rooms2.js). from: the weapon's end, to: where it
  // lands; o.r: how far round there it strikes, o.floor: the ground there. (An arrow is a shot of its own: combat.js)
  MF.shot = function (type, from, to, o) {
    const X = G.fx, S = G.sfx, r = (k) => (Math.random() - 0.5) * k;
    if (type === 'mage') {
      const R = (o && o.r) || 0, c = to.clone(); if (o && o.floor > -Infinity) c.y = Math.max(o.floor, to.y - 6);
      X.lightning(from, to, 0xcfe0ff); X.flash(from, 0xcfe0ff, 10, 0.08, 6); if (S.zap) S.zap(to);
      if (R) { // (as far as it reaches: the current runs out over the ground to the rim of it)
        X.ring(c.clone().setY(c.y + 0.08), R, 0xcfe0ff, 0.35);
        const a0 = Math.random() * 6.28, q = V3(c.x, c.y + 0.25, c.z); for (let i = 0; i < 7; i++) { const a = a0 + i / 7 * PI * 2 + r(0.5), e = R * (0.86 + Math.random() * 0.14); X.arcBolt(q, V3(c.x + Math.cos(a) * e, c.y + 0.1, c.z + Math.sin(a) * e), { col: 0xcfe0ff, w: 0.045, life: 0.14, k: 0.8 }); }
        X.dust(c, V3(0, 1, 0), 0x6a645a, 3);
      }
    } else if (type === 'medic') {
      const d = to.clone().sub(from).normalize(); X.tracer(from, to, 0xffd8a0, 0.02, 0.07); X.flash(from, 0xffb060, 14, 0.05, 7); X.sparks(to, d.clone().negate(), 3, 0xffc080, 4);
      for (let i = 0; i < 3; i++) X.add.spawn(from.x + d.x * 0.05 * i, from.y + d.y * 0.05 * i, from.z + d.z * 0.05 * i, d.x * 2, d.y * 2, d.z * 2, 0.05, 0.16 - 0.03 * i, 0.03, 1.6, 0.95, 0.42, 0.9, 0, 0);
      const s = V3(-d.z, 0, d.x); X.casing(from.clone().addScaledVector(d, -0.14).addScaledVector(s, -0.03), s.multiplyScalar(-1.6 + r(0.5)).setY(1.9 + r(0.5)), 'small'); if (S.gun) S.gun('pistol', { vol: 0.45, pos: from });
    } else if (type === 'bow') { if (S.launcher) S.launcher('crossbow', from); } else if (type === 'shield' || type === 'sword') { X.sparks(to, null, type === 'shield' ? 5 : 3, 0xffc890, 4); }
  };
  // one whose wound has been bound: a little lint and powder off the cloth
  MF.mend = (at) => { G.fx.dust(at, V3(0, 1, 0), 0xe4dccb, 3); };
  // The shapes of a type are cut once, half a second's work: behind an area's black, for those who are there (warmup.js) - the captain and
  // all he has to hire at his post, your own, a friend's (asked: team.js puts them there). A breath between each
  MF.asked = new Set();
  MF.needed = function () {
    const out = new Set(MF.asked), GM = G.game, m = GM && GM.run && GM.run.merc, w = G.world;
    if (m && m.left > 0) out.add(m.type);
    if (GM && GM.run && w && w.interactables && w.interactables.some((i) => i.ev && i.ev.id === 'merc')) for (const t of MF.types()) out.add(t);
    return [...out].filter((t) => TYPE[t] && !KIT[t]);
  };
  MF.types = () => Object.keys(TYPE);
  MF.warm = async function (list) { for (const t of list || MF.needed()) { try { kitOf(t); } catch (e) { console.warn('merc', t, e); } await new Promise((r) => setTimeout(r, 0)); } };
  // what they are drawn with, on plain shapes: with each area's late kit, so that one hired there needs no shader of its own
  MF.warmKit = function () {
    const g = new THREE.Group(), b = tone(box(0.1, 0.1, 0.1), 0x808080), bare = new THREE.BufferGeometry(); bare.setAttribute('position', b.attributes.position.clone()); bare.setIndex(b.index ? b.index.clone() : null);
    const put1 = (geo, m, sh) => { const o = new THREE.Mesh(geo, m); o.castShadow = !!sh; g.add(o); };
    for (const k of ['cloth', 'hide', 'steel', 'skin', 'gloss']) { put1(b, mat(k), true); put1(b, sheetMat(k), true); }
    if (G.KeepFigs) G.KeepFigs.warmKit(put1, b);
    for (const side of [THREE.BackSide, THREE.FrontSide]) put1(bare, new THREE.MeshBasicMaterial({ color: 0x50d8ff, side, transparent: true, opacity: 0, depthWrite: false, depthTest: side === THREE.BackSide, blending: side === THREE.BackSide ? THREE.NormalBlending : THREE.AdditiveBlending }));
    return g;
  };
})();
