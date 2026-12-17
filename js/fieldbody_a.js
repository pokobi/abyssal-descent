'use strict';
// Bodies of their own for three of fieldfoes_a.js's foes (they borrowed the cave spider's, the great bat's and the hound's):
//   骨蜘蛛   a spider put together out of an ossuary's bones: a pelvis for its body, a ribcage behind, a small skull low in front; each
//            leg a long bone (femurs, a humerus) and a rib, lashed with black sinew and rags. It falls apart into a heap and builds
//            itself up again, legs first, then the body, the skull last
//   大ガラス a raven grown too big: oily black feathers with a blue sheen, a heavy grey bill, a shaggy throat, a wedge of a tail, the
//            fingered tips of the wings; a broken spear in its feet
//   野犬     a starved stray: a deep narrow chest with the ribs showing, a tucked belly, the spine and the hip bones standing out, a low
//            head, one ear torn; mottled grey-brown, mud up its legs, a cut rope about its neck
// Each is sculpted once (gfx.js distance fields, a colour at every corner) and shared by every body of the kind; a body is about
// as many draws as the others. What they do is fieldfoes_a.js's: the poses here read only what every screen has of a foe (atk,
// wind, how it moves), so a guest's copy moves as the host's does.
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V;
  const GX = () => G.GFX, SS = () => G.GFX.S;
  const sm = (k) => k * k * (3 - 2 * k), cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1);
  const lerp = (a, b, k) => a + (b - a) * k;

  // ---------------------------------------------------------------- shapes made once (kept: a body's removal throws away its materials, never these)
  const GEO = {};
  const gk = (k, f) => GEO[k] || (GEO[k] = f());
  const hsh = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k);
    const a = lerp(lerp(hsh(i, j, k), hsh(i + 1, j, k), u), lerp(hsh(i, j + 1, k), hsh(i + 1, j + 1, k), u), v);
    const b = lerp(lerp(hsh(i, j, k + 1), hsh(i + 1, j, k + 1), u), lerp(hsh(i, j + 1, k + 1), hsh(i + 1, j + 1, k + 1), u), v);
    return lerp(a, b, w);
  };
  const CELLK = 1.6, lin = (v) => Math.pow(Math.max(0, v), 2.2);
  const fbm = (x, y, z) => vn(x, y, z) * 0.55 + vn(x * 2.1 + 7.3, y * 2.1, z * 2.1) * 0.3 + vn(x * 4.3, y * 4.3 + 3.1, z * 4.3) * 0.15;
  // a distance field made into a shape, with a colour at each corner (col(x, y, z, nx, ny, nz, out)) and the texture laid by facing
  function sculpt(fn, b0, b1, cell, col, uvk) {
    const g = SS().mesh(fn, b0, b1, cell * CELLK), ps = g.attributes.position, nr = g.attributes.normal, n = ps.count, k = uvk || 3, o = [1, 1, 1];
    let uv = g.attributes.uv; if (!uv) { uv = new THREE.BufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('uv', uv); }
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i), nx = nr.getX(i), ny = nr.getY(i), nz = nr.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (ax >= ay && ax >= az) uv.setXY(i, z * k, y * k); else if (ay >= az) uv.setXY(i, x * k, z * k); else uv.setXY(i, x * k, y * k);
      col(x, y, z, nx, ny, nz, o); c[i * 3] = lin(o[0]); c[i * 3 + 1] = lin(o[1]); c[i * 3 + 2] = lin(o[2]);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  }
  // a colour at each corner of a shape made otherwise (a copy, without an index)
  function paint(g0, col, uvk) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone(); if (!g.attributes.normal) g.computeVertexNormals();
    const ps = g.attributes.position, nr = g.attributes.normal, n = ps.count, c = new Float32Array(n * 3), o = [1, 1, 1];
    if (!g.attributes.uv || uvk) { const uv = new Float32Array(n * 2), k = uvk || 3; for (let i = 0; i < n; i++) { const ax = Math.abs(nr.getX(i)), ay = Math.abs(nr.getY(i)), az = Math.abs(nr.getZ(i)), x = ps.getX(i) * k, y = ps.getY(i) * k, z = ps.getZ(i) * k; if (ax >= ay && ax >= az) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else if (ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = z; } else { uv[i * 2] = x; uv[i * 2 + 1] = y; } } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
    for (let i = 0; i < n; i++) { col(ps.getX(i), ps.getY(i), ps.getZ(i), nr.getX(i), nr.getY(i), nr.getZ(i), o); c[i * 3] = lin(o[0]); c[i * 3 + 1] = lin(o[1]); c[i * 3 + 2] = lin(o[2]); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  }
  const xf = (g, p, r, s) => GX().Geo.xf(g, p, r, s);
  // shapes put together into one (position, normal, uv, colour)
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

  // ================================================================ 骨蜘蛛
  const boneCol = (seed) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 9 + seed, y * 9, z * 9), m = vn(x * 34, y * 34 + seed, z * 34), st = fbm(x * 22 + 5, y * 22, z * 22 + seed);
    let r = 0.88 - 0.14 * n, g = 0.82 - 0.16 * n, b = 0.68 - 0.2 * n;
    const dirt = Math.max(0, -ny) * 0.3 + (m > 0.66 ? (m - 0.66) * 1.6 : 0) + Math.max(0, n - 0.56) * 1.1 + Math.max(0, st - 0.6) * 1.4;
    o[0] = r * (1 - dirt); o[1] = g * (1 - dirt * 1.08); o[2] = b * (1 - dirt * 1.2);
  };
  const SINEW = [0.2, 0.17, 0.15];
  const sinewCol = (x, y, z, nx, ny, nz, o) => { const k = 0.8 + 0.4 * vn(x * 60, y * 60, z * 60); o[0] = SINEW[0] * k; o[1] = SINEW[1] * k; o[2] = SINEW[2] * k; };
  // a rib for the lower leg, along +x from the knee to its point (a little bowed up, flat side on), knobbed at the knee, bound there
  // with black sinew; short: snapped off and splinted with a bone and cord
  function ribLeg(L, broken) {
    const pts = [V(0, 0, 0), V(L * 0.28, 0.045, 0), V(L * 0.62, 0.03, 0), V(L * 0.86, 0.008, 0), V(L, -0.004, 0)], cv = new THREE.CatmullRomCurve3(pts), N = 18, RS = 6;
    const tube = new THREE.TubeGeometry(cv, N, 1, RS, false), p = tube.attributes.position, q = V(0, 0, 0);
    for (let i = 0; i <= N; i++) {
      const u = i / N, r = lerp(0.019, 0.0035, Math.pow(u, 0.8)) * (1 + 0.12 * Math.sin(u * 23)); cv.getPointAt(u, q);
      for (let j = 0; j <= RS; j++) { const k = i * (RS + 1) + j; p.setXYZ(k, q.x + (p.getX(k) - q.x) * r, q.y + (p.getY(k) - q.y) * r * 1.25, q.z + (p.getZ(k) - q.z) * r * 0.75); }
    }
    tube.computeVertexNormals();
    const bone = cmerge([paint(tube, boneCol(L * 7), 6), paint(new THREE.SphereGeometry(0.026, 8, 6), boneCol(L * 9), 6)].concat(broken ? [paint(xf(new THREE.CylinderGeometry(0.007, 0.009, L * 0.5, 5), [L * 0.74, 0.03, 0.016], [0, 0, Math.PI / 2 + 0.06]), boneCol(3), 6)] : []));
    const wraps = [];
    for (const [x0, r, n] of broken ? [[0.045, 0.027, 3], [L * 0.52, 0.028, 4], [L * 0.86, 0.022, 3]] : [[0.045, 0.027, 3]]) for (let i = 0; i < n; i++) {
      const t = new THREE.TorusGeometry(r, 0.0045, 4, 10); t.rotateY(Math.PI / 2 + 0.25 * (i - 1)); t.translate(x0 + i * 0.011, 0.015 + (broken && x0 > 0.1 ? 0.015 : 0), 0);
      wraps.push(paint(t, sinewCol));
    }
    // (a strip of sinew from the femur's end over the knee: what holds the two together)
    wraps.push(paint(xf(new THREE.CylinderGeometry(0.006, 0.009, 0.09, 5), [-0.02, 0.022, 0], [0, 0, Math.PI / 2 - 0.3]), sinewCol));
    return cmerge([bone].concat(wraps));
  }
  // an upper leg: a long bone from the hip along +x (femur, or a humerus on one), black sinew wrapped at both ends
  function upperLeg(kind, side) {
    const hum = kind === 'hum', L = hum ? 0.4 : 0.43, r0 = hum ? 0.013 : 0.015;
    const prof = [[0.0005, 0], [0.012, 0.004], [r0 * 1.45, 0.03], [r0 * 1.1, 0.07], [r0, L * 0.3], [r0 * 0.92, L * 0.55], [r0 * 1.05, L * 0.78], [r0 * 1.5, L - 0.035], [r0 * 1.8, L - 0.012], [r0 * 1.2, L], [0.0005, L]];
    // (along +x)
    const sh = xf(GX().Geo.lathe(prof, 8), [0, 0, 0], [0, 0, -Math.PI / 2]);
    const knob = (r, x, y, z) => xf(new THREE.SphereGeometry(r, 8, 6), [x, y, z]);
    const parts = [sh, hum ? knob(0.028, 0.012, 0.006, 0) : knob(0.024, 0.006, 0.02, 0.004), knob(hum ? 0.015 : 0.02, L - 0.01, -0.01, hum ? 0.0 : 0.013), knob(hum ? 0.017 : 0.02, L - 0.01, -0.01, hum ? 0.012 : -0.013)];
    // (the neck of the femur, the trochanter)
    if (!hum) parts.push(xf(GX().Geo.rod([0.006, 0.02, 0.004], [0.04, 0.0, 0], 0.011, 6, 0.014), [0, 0, 0]), knob(0.016, 0.045, -0.012, -0.004));
    const g = cmerge(parts.map((q) => paint(q, boneCol(side * 3 + (hum ? 9 : 0)), 6)));
    const parts2 = [g];
    for (const [x0, r] of [[0.05, 0.026], [L - 0.06, 0.03]]) for (let i = 0; i < 3; i++) { const t = new THREE.TorusGeometry(r, 0.0045, 4, 10); t.rotateY(Math.PI / 2 + 0.3 * (i - 1)); t.translate(x0 + i * 0.012, 0, 0); parts2.push(paint(t, sinewCol)); }
    const out = cmerge(parts2); out.userData.L = L; return out;
  }
  // rags: torn strips of grave linen hanging from it (a strip: w wide, h long, its foot torn ragged, bent as it hangs)
  function rag(w, h, seed, bend) {
    const g = new THREE.PlaneGeometry(w, h, 2, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), v = (h / 2 - y) / h, j = hsh(i, seed, 7);
      p.setY(i, -v * h - (v > 0.8 ? (j - 0.5) * h * 0.25 : 0)); p.setX(i, x * (1 - v * 0.2) + (v > 0.6 ? (j - 0.5) * w * 0.4 : 0));
      p.setZ(i, Math.sin(v * 2.2 + seed) * 0.012 + v * v * (bend || 0));
    }
    g.computeVertexNormals();
    return paint(g, (x, y, z, nx, ny, nz, o) => { const k = 0.75 + 0.35 * vn(x * 40 + seed, y * 40, 0) - Math.max(0, -y - h * 0.6) * 1.2; o[0] = 0.5 * k; o[1] = 0.45 * k; o[2] = 0.36 * k; }, 8);
  }
  const boneGeo = () => gk('bonespider', () => {
    const K = GX().bones(), G0 = {};
    // the body: a pelvis laid face down (the sacrum up), the spine behind it, the neck's bones before it
    G0.body = cmerge([
      paint(xf(K.pelvis.clone(), [0, 0, 0.03], [Math.PI / 2, 0, 0], [1.02, 1.02, 1.02]), boneCol(1), 6),
      paint(xf(K.lumbar.clone(), [0, 0.045, -0.2], [Math.PI / 2 - 0.12, 0, 0], [1.05, 1.05, 1.05]), boneCol(2), 6),
      paint(xf(K.neck.clone(), [0, 0.02, 0.1], [Math.PI / 2 - 0.35, 0, 0], [1.1, 1.1, 1.1]), boneCol(3), 6),
    ].concat([[-0.12, 0.13], [0.11, 0.12], [0.0, -0.06]].map(([x, z], i) => paint(xf(new THREE.TorusGeometry(0.03, 0.005, 4, 9), [x, 0.03, z], [Math.PI / 2 + 0.2 * i, 0.4 * i, 0]), sinewCol))));
    // the ribcage behind: its spine up, its narrow top toward the body, the lowest ribs flaring at the back
    G0.abd = paint(xf(K.chest.clone(), [0, 0.0, 0], [Math.PI / 2, 0, 0], [0.86, 0.86, 0.95]), boneCol(4), 6);
    G0.skull = paint(K.skull, boneCol(5), 9); G0.jaw = paint(K.jaw, boneCol(6), 9);
    G0.rib = ribLeg(0.64, false); G0.ribB = ribLeg(0.46, true);
    G0.fem = [upperLeg('fem', 1), upperLeg('fem', -1), upperLeg('hum', 1)];
    G0.rags = cmerge([xf(rag(0.07, 0.2, 1, 0.03), [0.09, -0.02, 0.06], [0, 0.4, 0.15]), xf(rag(0.05, 0.15, 2, -0.02), [-0.06, -0.03, -0.1], [0, -0.7, -0.1]), xf(rag(0.09, 0.12, 3, 0.02), [0.0, -0.05, -0.32], [0.2, 0.1, 0])]);
    G0.ragL = cmerge([xf(rag(0.05, 0.13, 4, 0.02), [0.22, 0.0, 0.02], [0, 0, 0.3]), xf(rag(0.04, 0.09, 5, -0.01), [0.3, -0.01, -0.02], [0.3, 0.5, 0])]);
    // what lies about the heap: a hand's bones, a foot's, a few vertebrae, a broken rib
    G0.loose = cmerge([
      paint(xf(K.hand.clone(), [0.28, 0.02, 0.22], [Math.PI / 2, 0.4, 0.3]), boneCol(7), 6),
      paint(xf(K.foot.clone(), [-0.3, 0.07, -0.18], [0.2, 2.2, 1.4]), boneCol(8), 6),
      paint(xf(K.neck.clone(), [-0.18, 0.02, 0.3], [Math.PI / 2, 0.9, 0.1]), boneCol(9), 6),
      paint(xf(ribLeg(0.22, false), [0.2, 0.015, -0.3], [0, 2.1, 0.05]), boneCol(10), 6),
    ]);
    return G0;
  });
  X.PLANCOL.bonespider = { skin: '#d8cdb4', sec: '#2a2420', rough: 0.95, blood: 0xb8ac90, tex: 'skin' };
  // legs: front to back, where each sits on the pelvis, which way it points, what bone it is (and the one broken rib, the humerus)
  const BLEGS = [[0.12, 0.10, 0.72], [0.06, 0.13, 0.25], [-0.01, 0.13, -0.2], [-0.08, 0.11, -0.66]];
  B.bonespider = function (root, M) {
    const BG = boneGeo(), mat = coat(M.skin, 'bone', { roughness: 0.95 }), cloth = mkMat(M, { roughness: 1, side: THREE.DoubleSide }, 'weave');
    M.eye.emissiveIntensity = 1.5;
    const body = joint(root, 0, 0.38, 0);
    put(body, BG.body, mat); put(body, BG.rags, cloth);
    const abd = joint(body, 0, 0.03, -0.12); put(abd, BG.abd, mat, 0, 0, -0.29);
    const head = joint(body, 0, 0.03, 0.2);
    const skg = joint(head, 0, -0.05, 0); skg.scale.setScalar(0.78); skg.rotation.x = 0.2;
    put(skg, BG.skull, mat, 0, -0.02, 0);
    const jaw = joint(skg, 0, -0.03, 0); put(jaw, BG.jaw, mat);
    for (const s of [-1, 1]) X.mesh(skg, G.Props.PG.sph, M.eye, 0.011, 0.011, 0.008, s * 0.031, 0.038, 0.046);
    const legs = [];
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const [z, x, yaw] = BLEGS[i], broken = i === 3 && s < 0, hum = i === 1 && s > 0;
      const hip = joint(body, s * x, 0.005, z);
      const base = s > 0 ? -yaw : Math.PI + yaw;
      hip.rotation.y = base;
      const up = joint(hip, 0, 0, 0), fg = hum ? BG.fem[2] : BG.fem[s > 0 ? 0 : 1];
      put(up, fg, mat); if (i === 0 && s > 0) put(up, BG.ragL, cloth);
      const L1 = fg.userData.L || 0.43, kn = joint(up, L1, 0, 0), L2 = broken ? 0.46 : 0.64;
      put(kn, broken ? BG.ribB : BG.rib, mat);
      const r = hsh(i, s + 3, 11), r2 = hsh(i, s + 5, 13);
      // (its pose in the heap: flat out, or folded back over itself)
      const ha = -0.1 + r * 0.22, hb = r2 < 0.45 ? Math.PI - 0.25 - ha : -ha - 0.08 + r2 * 0.12;
      legs.push({ hip, up, kn, s, i, base, L1, L2, ph: (i + (s > 0 ? 1 : 0)) % 2 ? Math.PI : 0, ha, hb, hy: (r - 0.5) * 2.2, hr: (r2 - 0.5) * 1.4, hx: s * x, z });
    }
    const loose = joint(root, 0, 0, 0); put(loose, BG.loose, mat); loose.visible = false;
    const st = { heap: 0, hc: 0, lp: 0, wl: 0, riseT: 9, tap: 0 };
    const fa = { vy: 0, blood: 0xb8ac90 };
    // the whole pose from where it is: hp the heap (0 standing .. 1 a heap of bones), and the rest
    function pose(a, hp, dt) {
      const t = a.t || 0, w = hp > 0.02 ? 0 : a.wind || 0, mv = (a.mv || 0) * (1 - hp), fl = a.flinch || 0;
      // (legs first, then the body, the skull last as it builds itself up)
      const hL = c01((hp - 0.5) / 0.5), hB = c01((hp - 0.15) / 0.6), hH = c01(hp / 0.45);
      const lp = st.lp, wl = st.wl;
      // the body: low and nose-up while it coils against the wall, down to the floor in a heap
      const by = lerp(0.38 - 0.13 * w + Math.abs(Math.sin((a.walk || 0) * 3.2)) * 0.02 * mv - fl * 0.04 + lp * 0.03, 0.09, hB);
      body.position.y = by;
      body.rotation.x = lerp(-0.36 * w + fl * 0.25 + lp * cl(-fa.vy * 0.05, -0.3, 0.35) + Math.sin(t * 1.7) * 0.015, 0.1, hB);
      body.rotation.z = lerp(Math.sin((a.walk || 0) * 1.6) * 0.04 * mv + Math.sin(t * 37) * 0.02 * w, 0.32, hB);
      abd.rotation.x = lerp(0.12 * w + Math.sin(t * 1.3) * 0.03, 0.25, hB); abd.rotation.z = -0.45 * hB; abd.position.x = -0.06 * hB;
      head.position.set(0.07 * hH, 0.03 - 0.2 * hH, 0.2 + 0.03 * hH);
      head.rotation.set(lerp(-0.3 * w + lp * 0.25 + fl * -0.4, 0.5, hH), lerp(Math.sin(t * 0.8) * 0.15 * (1 - w), 0.6, hH), lerp(0, 1.35, hH));
      jaw.rotation.x = lerp(0.06 + w * 0.5 + lp * 0.85 + Math.max(0, Math.sin(t * 13) * Math.sin(t * 2.3)) * 0.35 + (a.atk || 0) * 0.2, 0.55, hH);
      loose.visible = hB > 0.25; if (loose.visible) { const k = sm(c01((hB - 0.25) / 0.6)); loose.scale.set(k, k, k); }
      const rx = body.rotation.x;
      for (const l of legs) {
        const rear = l.i >= 2, front = l.i === 0;
        // the walk: four legs at a time, the others planted; a leg tapped now and then standing
        const p = (a.walk || 0) * 1.6 + l.ph, sw = Math.sin(p) * 0.3 * mv, lift = Math.max(0, Math.cos(p)) * 0.4 * mv;
        const tapI = Math.floor(t * 0.7) % 8, tap = (1 - mv) * (1 - w) * (tapI === l.i * 2 + (l.s > 0 ? 1 : 0) ? Math.max(0, Math.sin(fract(t * 0.7) * Math.PI * 2)) * 0.35 : 0);
        // coiled: the rear legs high against the wall, the front ones drawn in, shaking; leaping: every leg thrown open at once
        const wk = w * (rear ? 1.1 : 0.7), shake = Math.sin(t * 41 + l.i * 2 + l.s) * 0.04 * w;
        let aa = 0.42 + lift + tap + wk * 0.6 + shake + fl * 0.3 * Math.sin(l.i + t * 20);
        aa = lerp(aa, -0.08 + (front ? 0.25 : 0), lp);
        const fw = sw + (front ? 0.3 : rear ? -0.25 : 0) * lp;
        let yaw = l.base + (l.s > 0 ? -fw : fw);
        if (wl > 0) yaw += (l.s > 0 ? 1 : -1) * (front ? 0.2 : -0.15) * wl;
        // (where the foot comes down: the rib reaches the floor from wherever the knee is)
        const H = by + l.z * -Math.sin(rx), ky = H + l.L1 * Math.sin(aa);
        let bb = -Math.asin(cl(ky / l.L2, -1, 1)) - aa;
        bb = lerp(bb, -0.35, lp);
        l.hip.rotation.y = lerp(yaw, l.base + l.hy, hL); l.hip.rotation.x = l.hr * hL;
        l.hip.position.x = l.hx * (1 - 0.6 * hL); l.hip.position.z = l.z * (1 - 0.5 * hL);
        l.up.rotation.z = lerp(aa, l.ha, hL);
        l.kn.rotation.z = lerp(bb, l.hb, hL);
      }
    }
    const fract = (x) => x - Math.floor(x);
    const model = {
      J: { body, abd, head, jaw, legs, loose }, h: 0.8, r: 0.6, fa, core: { r: 0.19, o: V(0, 0.36, -0.12) },
      hits: [{ n: head, r: 0.15, part: 'head', o: V(0, 0.0, 0.03) }, { n: body, r: 0.21, part: 'body', o: V(0, 0.01, 0.0) }, { n: abd, r: 0.24, part: 'body', o: V(0, 0.01, -0.18) }],
      orn: { head, back: body, backZ: [-0.3, 0.1], backY: 0.12 },
      animate(a) {
        const dt = clock(st, a.t || 0), atk = a.atk || 0;
        // the heap: atk 0.3 held (fieldfoes_a.js: it lies as bones while it crawls)
        const heapNow = Math.abs(atk - 0.3) < 0.03;
        st.hc = heapNow ? st.hc + dt : 0;
        const want = st.hc > 0.06 || (heapNow && !dt) ? 1 : 0;
        if (want > st.heap) st.heap = dt ? Math.min(1, st.heap + dt * 4.5) : 1;
        else if (want < st.heap) { if (st.heap >= 0.99) st.riseT = 0; st.heap = Math.max(0, st.heap - dt * 2.4); }
        st.riseT += dt;
        // the leap off the wall: atk 1 in the air, not the rise out of the heap
        const leap = atk > 0.9 && st.riseT > 0.7 && st.heap < 0.05 && (Math.abs(fa.vy) > 0.6 || st.lp > 0.5);
        st.lp = dt ? U.damp(st.lp, leap ? 1 : 0, leap ? 22 : 7, dt) : leap ? 1 : 0;
        st.wl = dt ? U.damp(st.wl, a.wind > 0 && st.heap < 0.05 ? a.wind : 0, 10, dt) : a.wind || 0;
        pose(a, st.heap, dt);
      },
      // fallen (first death: down to rise again; E.riseShow) or dead: a heap; up again, legs first
      down(k) { root.rotation.z = 0; root.position.y = 0; st.heap = k; st.lp = 0; st.wl = 0; st.riseT = 9; pose({ t: st.t0 || 0, walk: 0, mv: 0, atk: 0, wind: 0, flinch: 0 }, k, 0); },
      die(e) { root.rotation.z = 0; root.position.y = 0; const k = sm(c01(e.deathT / 0.45)); st.heap = Math.max(st.heap, k); pose({ t: e.deathT, walk: 0, mv: 0, atk: 0, wind: 0, flinch: 0 }, st.heap, 0); },
    };
    return model;
  };

  // ================================================================ 大ガラス
  X.PLANCOL.crow = { skin: '#1c1a20', sec: '#2e2c2c', rough: 0.45, blood: 0x4a0a0a, tex: 'skin' };
  // the feathers' own picture: close barbs off a shaft, the tips of the rows over them (grey: the colours are the corners')
  const featherTex = () => gk('crowTex', () => {
    const cv = document.createElement('canvas'), S = 256; cv.width = cv.height = S;
    const g = cv.getContext('2d'); g.fillStyle = '#c8c8cc'; g.fillRect(0, 0, S, S);
    let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 900; i++) { const x = rnd() * S, y = rnd() * S, l = 4 + rnd() * 10, a = -0.6 + rnd() * 0.25; g.strokeStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '40,40,48'},${0.05 + rnd() * 0.12})`; g.lineWidth = 0.6 + rnd() * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) { const x = (c + (r % 2) * 0.5) * S / 8, y = r * S / 8; g.strokeStyle = 'rgba(20,20,26,0.35)'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, S / 15, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  });
  const FEA = [0.15, 0.15, 0.185];
  // a feather's colour: black with a blue-violet cast, the shaft a shade lighter, the tip worn browner; some old and faded
  const featherCol = (L, old) => (x, y, z, nx, ny, nz, o) => {
    const u = c01(x / L), j = vn(x * 30, z * 30, L * 10);
    let r = FEA[0] * (0.85 + 0.3 * j), g = FEA[1] * (0.85 + 0.3 * j), b = FEA[2] * (0.9 + 0.3 * j);
    const tip = sm(c01((u - 0.72) / 0.28)) * (0.6 + old);
    r += (0.3 - r) * tip * 0.5; g += (0.26 - g) * tip * 0.5; b += (0.23 - b) * tip * 0.5;
    o[0] = r; o[1] = g; o[2] = b;
  };
  // one feather, along +x from its root: a thin blade, rounded tip, a little cupped; emarginated: the outer primaries narrow toward
  // the tip (the raven's fingers)
  function feather(L, W, emarg, old, seed) {
    const n = 9, pts = [];
    for (let i = 0; i <= n; i++) { const u = i / n, w = W * (u < 0.12 ? 0.45 + u * 4.5 : 1) * (emarg && u > 0.5 ? 1 - (u - 0.5) * 0.9 : 1) * (u > 0.8 ? Math.sqrt(Math.max(0, 1 - ((u - 0.8) / 0.2) ** 2)) * 0.85 + 0.15 : 1); pts.push([u * L, w * 0.42]); }
    for (let i = n; i >= 0; i--) { const u = i / n, w = W * (u < 0.12 ? 0.45 + u * 4.5 : 1) * (emarg && u > 0.5 ? 1 - (u - 0.5) * 0.6 : 1) * (u > 0.8 ? Math.sqrt(Math.max(0, 1 - ((u - 0.8) / 0.2) ** 2)) * 0.85 + 0.15 : 1); pts.push([u * L, -w * 0.58]); }
    const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0035, bevelEnabled: false, curveSegments: 2 });
    // (the blade flat in x-z, +z the leading vane)
    g.translate(0, 0, -0.0018); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), u = x / L; p.setY(i, p.getY(i) - 0.035 * L * u * u + Math.abs(z) * 0.18 * (1 - u) - (hsh(i, seed, 3) - 0.5) * 0.002 * u); }
    g.computeVertexNormals();
    const out = paint(g, featherCol(L, old || 0));
    const uv = out.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 4);
    return out;
  }
  // feathers laid along a line: root at r, pointing along angle a in x-z (0 = +x, -PI/2 = back), lifted dy, tilted tilt
  const lay = (f, r, a, dy, tilt) => xf(f, [r[0], r[1] + (dy || 0), r[2]], [tilt || 0, -a, 0]);
  const crowGeo = () => gk('crow', () => {
    const S = SS(), G0 = {};
    const bodyCol = (x, y, z, nx, ny, nz, o) => { const j = vn(x * 40, y * 40, z * 40), k = fbm(x * 8, y * 8, z * 8); o[0] = FEA[0] * (0.75 + 0.5 * j) + 0.05 * k; o[1] = FEA[1] * (0.75 + 0.5 * j) + 0.04 * k; o[2] = FEA[2] * (0.8 + 0.5 * j) + 0.03 * k; };
    // (the feathers' tiers: a step back at each row, so the body's coat reads as laid feathers)
    const tier = (x, y, z, f) => 0.0032 * ((z * f + 0.35 * Math.sin(x * 37 + y * 23)) - Math.floor(z * f + 0.35 * Math.sin(x * 37 + y * 23)));
    G0.body = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0, 0, 0.1, 0.095, 0.19);
      d = S.smin(d, S.ell(x, y, z, 0, -0.025, 0.07, 0.098, 0.095, 0.12), 0.04);
      d = S.smin(d, S.ell(x, y, z, 0, 0.012, -0.17, 0.062, 0.042, 0.11), 0.04);
      for (const s of [-1, 1]) d = S.smin(d, S.ell(x, y, z, s * 0.055, 0.045, 0.06, 0.055, 0.04, 0.09), 0.03);
      // (the coverts under the tail)
      d = S.smin(d, S.ell(x, y, z, 0, -0.07, -0.15, 0.05, 0.035, 0.08), 0.03);
      return d + tier(x, y, z, 13);
    }, [-0.15, -0.14, -0.31], [0.15, 0.13, 0.23], 0.0065, bodyCol, 5);
    // the neck with its shaggy throat (the hackles: lances of feather hanging off it)
    G0.neck = sculpt((x, y, z) => {
      let d = S.cap(x, y, z, 0, -0.012, -0.04, 0, 0.022, 0.07, 0.052);
      for (const [hx, hz, l] of [[-0.024, 0.045, 0.05], [0, 0.055, 0.058], [0.024, 0.045, 0.05], [-0.012, 0.02, 0.045], [0.014, 0.022, 0.048], [0, -0.004, 0.04]]) d = S.smin(d, S.cone(x, y, z, hx, -0.02, hz, hx * 1.2, -0.02 - l, hz - 0.035, 0.013, 0.0015), 0.008);
      return d + tier(x, y, z, 20) * 0.7;
    }, [-0.08, -0.1, -0.1], [0.08, 0.09, 0.13], 0.005, bodyCol, 7);
    G0.head = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.01, 0, 0.046, 0.045, 0.056);
      d = S.smin(d, S.ell(x, y, z, 0, 0.018, 0.035, 0.036, 0.032, 0.04), 0.02);
      // (the bristles over the bill's root)
      d = S.smin(d, S.ell(x, y, z, 0, 0.004, 0.064, 0.021, 0.02, 0.032), 0.012);
      for (const s of [-1, 1]) d = S.smin(d, S.ell(x, y, z, s * 0.033, -0.006, 0.02, 0.022, 0.03, 0.035), 0.015);
      return d + tier(x, y, z, 30) * 0.5;
    }, [-0.07, -0.06, -0.08], [0.07, 0.08, 0.11], 0.0042, bodyCol, 9);
    // the bill: deep and arched, hooked a little at its end; the lower half apart (it opens)
    const billCol = (x, y, z, nx, ny, nz, o) => { const j = vn(x * 90, y * 90, z * 90), u = c01((z - 0.05) / 0.1); const k = 0.3 + 0.06 * j + 0.06 * u; o[0] = k; o[1] = k * 0.98; o[2] = k * 0.98; };
    G0.bill = sculpt((x, y, z) => {
      const xx = x / 0.62;
      let d = S.cone(xx, y, z, 0, -0.002, 0.045, 0, -0.012, 0.158, 0.021, 0.003);
      d = S.smin(d, S.ell(xx, y, z, 0, 0.002, 0.09, 0.016, 0.016, 0.06), 0.012);
      d = S.smin(d, S.cone(xx, y, z, 0, -0.008, 0.15, 0, -0.022, 0.165, 0.004, 0.0015), 0.004);
      return Math.max(d, -(y + 0.013) + 0.0);
    }, [-0.03, -0.03, 0.03], [0.03, 0.03, 0.18], 0.0028, billCol, 12);
    G0.jaw = sculpt((x, y, z) => { const xx = x / 0.66; return Math.max(S.cone(xx, y, z, 0, -0.002, 0.0, 0, 0.002, 0.098, 0.015, 0.003), y - 0.003); }, [-0.03, -0.03, -0.02], [0.03, 0.02, 0.11], 0.0028, billCol, 12);
    // a wing (built for +x): the arm with its secondaries and two rows of coverts; the hand with its primaries, the outer five
    // fingers; on the left one missing (a gap in the fan)
    const wing = (side) => {
      const arm = sculpt((x, y, z) => S.smin(S.cap(x, y / 0.6, z, 0, 0, 0, 0.18, 0, 0.035, 0.03), S.cap(x, y / 0.6, z, 0.18, 0, 0.035, 0.37, 0, 0.0, 0.02), 0.03), [-0.04, -0.04, -0.05], [0.41, 0.04, 0.09], 0.0055, bodyCol, 6);
      const A = [arm];
      for (let i = 0; i < 11; i++) { const x = 0.02 + i * 0.033, L = 0.21 + Math.sin(i / 10 * Math.PI) * 0.025, f = feather(L, 0.052, false, hsh(i, side, 1) * 0.5, i + side * 20); A.push(lay(f, [x, -0.006 - i * 0.0007, 0.012], -Math.PI / 2 + 0.02 * i + (hsh(i, side, 2) - 0.5) * 0.05, 0, -0.05)); }
      for (let i = 0; i < 9; i++) { const x = 0.03 + i * 0.04, f = feather(0.12, 0.045, false, 0.2, i + 40); A.push(lay(f, [x, 0.006, 0.025], -Math.PI / 2 + 0.03 * i, 0.004, -0.08)); }
      for (let i = 0; i < 10; i++) { const x = 0.02 + i * 0.036, f = feather(0.065, 0.04, false, 0.1, i + 60); A.push(lay(f, [x, 0.014, 0.035], -Math.PI / 2 + 0.05, 0.006, -0.12)); }
      const hand = [sculpt((x, y, z) => S.cap(x, y / 0.6, z, 0, 0, 0, 0.1, 0, -0.008, 0.017), [-0.03, -0.03, -0.04], [0.13, 0.03, 0.04], 0.005, bodyCol, 6)];
      for (let i = 0; i < 9; i++) {
        if (side < 0 && i === 5) continue;
        const k = i / 8, L = 0.27 + 0.13 * Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.62), f = feather(L, i >= 4 ? 0.05 : 0.056, i >= 4, hsh(i, side, 4) * 0.6, i + 80 + side * 9);
        hand.push(lay(f, [0.01 + k * 0.09, -0.004 - k * 0.004, 0.004], -Math.PI / 2 + 0.25 + k * 1.28 + (i >= 4 ? (k - 0.5) * 0.12 : 0), 0, 0.03 * k));
      }
      for (let i = 0; i < 7; i++) { const k = i / 6, f = feather(0.1, 0.042, false, 0.2, i + 120); hand.push(lay(f, [0.005 + k * 0.08, 0.008, 0.012], -Math.PI / 2 + 0.4 + k * 1.1, 0.004, -0.06)); }
      let ga = cmerge(A), gh = cmerge(hand);
      if (side < 0) { ga = flipX(ga); gh = flipX(gh); }
      return [ga, gh];
    };
    G0.wR = wing(1); G0.wL = wing(-1);
    // the tail: a wedge, the middle feathers longest; two halves that fan
    const tail = (side) => { const T = []; for (let i = 0; i < 6; i++) { const L = 0.27 - i * 0.017, f = feather(L, 0.06, false, hsh(i, side, 6) * 0.5, i + 150 + side * 7); T.push(lay(f, [0.008 * i, -0.002 * i, 0], -Math.PI / 2 + 0.07 * i, 0.0015 * i, 0)); } const g = cmerge(T); return side < 0 ? flipX(g) : g; };
    G0.tR = tail(1); G0.tL = tail(-1);
    // a leg: the feathered thigh; the bare grey shank and the toes, scaled, their claws black (the foot curls about the spear)
    G0.thigh = sculpt((x, y, z) => S.ell(x, y, z, 0, -0.02, 0, 0.028, 0.048, 0.034) + tier(x, y, z, 30) * 0.6, [-0.04, -0.08, -0.05], [0.04, 0.04, 0.05], 0.004, bodyCol, 9);
    const legCol = (x, y, z, nx, ny, nz, o) => { const j = vn(x * 200, y * 200, z * 200), cl0 = y < -0.012 && z > 0.035 ? 0.4 : 1; const k = (0.33 + 0.07 * j) * cl0; o[0] = k; o[1] = k * 0.97; o[2] = k * 0.95; };
    G0.shank = sculpt((x, y, z) => S.cap(x, y, z, 0, -0.04, 0, 0, -0.13, 0.018, 0.0085) + 0.0012 * Math.sin(y * 260), [-0.02, -0.15, -0.02], [0.02, -0.02, 0.04], 0.003, legCol, 14);
    G0.foot = sculpt((x, y, z) => {
      let d = S.sph(x, y, z, 0, 0, 0, 0.012);
      for (const [dx, l] of [[-0.016, 0.042], [0, 0.05], [0.016, 0.042]]) d = S.smin(d, S.chain(x, y, z, [[0, 0, 0], [dx * 0.7, -0.004, l * 0.55], [dx, -0.016, l * 0.9], [dx, -0.03, l * 0.98]], 0.0065, 0.002, 0.004), 0.006);
      d = S.smin(d, S.chain(x, y, z, [[0, 0, 0], [0, -0.005, -0.03], [0, -0.02, -0.042]], 0.006, 0.002, 0.004), 0.006);
      return d;
    }, [-0.035, -0.045, -0.055], [0.035, 0.02, 0.065], 0.0028, legCol, 14);
    // the spear it carries: an ash shaft snapped off and splintered, a leaf of rusted iron on its socket
    const spCol = (x, y, z, nx, ny, nz, o) => { if (z > 0.27) { const j = vn(x * 80, y * 80, z * 80); o[0] = 0.36 + 0.12 * j; o[1] = 0.3 + 0.08 * j; o[2] = 0.26 + 0.05 * j; } else { const j = vn(z * 40, x * 200, y * 200); o[0] = 0.48 + 0.08 * j; o[1] = 0.4 + 0.06 * j; o[2] = 0.3 + 0.04 * j; } };
    const leaf = new THREE.Shape([[0, 0], [0.018, 0.04], [0.02, 0.08], [0.008, 0.13], [0, 0.15], [-0.008, 0.13], [-0.02, 0.08], [-0.018, 0.04]].map((p) => new THREE.Vector2(p[0], p[1])));
    const blade = new THREE.ExtrudeGeometry(leaf, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 2 });
    const bl = blade; bl.rotateX(Math.PI / 2); bl.translate(0, 0, 0.31);
    G0.spear = cmerge([
      paint(xf(new THREE.CylinderGeometry(0.0105, 0.011, 0.62, 7, 4), [0, 0, -0.0], [Math.PI / 2, 0, 0]), spCol, 10),
      paint(xf(new THREE.CylinderGeometry(0.009, 0.013, 0.07, 7), [0, 0, 0.295], [Math.PI / 2, 0, 0]), spCol, 10),
      paint(bl, spCol, 10),
    ].concat([[0.004, 0.003, 0.06], [-0.005, -0.002, 0.045], [0.001, -0.006, 0.07]].map(([x, y, l], i) => paint(xf(new THREE.ConeGeometry(0.0045, l, 4), [x, y, -0.31 - l / 2], [-Math.PI / 2 + (i - 1) * 0.12, 0, 0]), spCol, 10))));
    return G0;
  });
  B.crow = function (root, M) {
    const CG = crowGeo(), fm = coat(M.skin, null, { roughness: 0.62, metalness: 0.22, envMapIntensity: 0.35 }), bm = coat(M.sec, null, { roughness: 0.45 }), wood = mkMat(M, { roughness: 0.85, metalness: 0.15 }, 'walnut');
    fm.map = featherTex(); const ft = GX().tex ? GX().tex('fur') : null; if (ft) { fm.normalMap = ft.normalMap; fm.normalScale = new THREE.Vector2(0.45, 0.45); }
    M.eye.emissiveIntensity = 1.1;
    const body = joint(root, 0, 0, 0); put(body, CG.body, fm);
    const neck = joint(body, 0, 0.035, 0.17); put(neck, CG.neck, fm);
    const head = joint(neck, 0, 0.032, 0.085); put(head, CG.head, fm); put(head, CG.bill, bm);
    const jaw = joint(head, 0, -0.013, 0.048); put(jaw, CG.jaw, bm);
    for (const s of [-1, 1]) X.mesh(head, G.Props.PG.sph, M.eye, 0.0075, 0.0075, 0.006, s * 0.04, 0.013, 0.045);
    const wings = [];
    for (const s of [-1, 1]) {
      const sh = joint(body, s * 0.085, 0.045, 0.06), w = s > 0 ? CG.wR : CG.wL; put(sh, w[0], fm);
      const tip = joint(sh, s * 0.37, 0, 0); put(tip, w[1], fm);
      wings.push({ sh, tip, s });
    }
    const tail = joint(body, 0, 0.012, -0.24), tails = [];
    for (const s of [-1, 1]) { const tj = joint(tail, s * 0.006, 0, 0); put(tj, s > 0 ? CG.tR : CG.tL, fm); tails.push({ tj, s }); }
    const legs = [];
    for (const s of [-1, 1]) {
      const hip = joint(body, s * 0.04, -0.07, -0.005); put(hip, CG.thigh, fm); put(hip, CG.shank, bm);
      const foot = joint(hip, 0, -0.13, 0.018); put(foot, CG.foot, bm);
      legs.push({ hip, foot, s });
    }
    const spear = joint(body, 0, -0.235, 0.02); put(spear, CG.spear, wood);
    const st = { lr: 0, pk: 0, spT: 0, spOn: 1, da: 0, prev: 0, lastRev: -9, sm: 0, fo: 0, hv: 0, pkA: 0 };
    const fa = { vy: 0 };
    function pose(a, dt, dead) {
      const t = a.t || 0, atk = a.atk || 0, w = a.wind || 0, fl = a.flinch || 0, mv = a.mv || 0;
      const pk = st.pkA, hv = st.hv, fo = st.fo;
      // the beat: slow and deep cruising (now and then held out in a glide), quick and wide hovering, wide and hard at your face
      const gl = c01(0.5 + Math.sin(t * 0.55 + 1.3) * 1.4) * (1 - hv) * (1 - pk);
      const om = 8.5 + 3.5 * hv + 3 * pk, amp = lerp(lerp(0.85, 0.12, gl), 1.05, Math.max(hv, pk));
      const ph = t * om, f = Math.sin(ph), up = Math.cos(ph);
      for (const wg of wings) {
        const s = wg.s;
        wg.sh.rotation.z = s * (0.12 + amp * 0.75 * f + fl * 0.4 + pk * 0.15);
        wg.sh.rotation.y = s * (-0.12 * f * (1 - hv) + (0.35 * up) * hv - pk * 0.15);
        wg.sh.rotation.x = 0.12 * up * amp + hv * 0.15;
        const fold = Math.max(0, up) * 0.85 * amp * (1 - gl) * (1 - pk * 0.6);
        wg.tip.rotation.y = s * fold; wg.tip.rotation.z = s * (amp * 0.35 * f - 0.05 * gl);
      }
      // the body: a little nose-down flying on, upright hovering over its mark and at your face
      body.rotation.x = lerp(0.08 + 0.08 * mv, -0.75, hv) - pk * 0.25 - fl * 0.4;
      body.rotation.z = fl * 0.3 * Math.sin(t * 30) + Math.sin(t * 0.9) * 0.05 * gl;
      body.position.y = -0.035 * f * amp;
      tail.rotation.x = lerp(0.05 + 0.08 * Math.sin(t * 1.1), 0.55, Math.max(hv, pk)) - 0.15 * up * (1 - gl);
      for (const tj of tails) tj.tj.rotation.y = tj.s * (0.06 + 0.32 * Math.max(hv, pk) + 0.1 * gl);
      // the head: it looks about in jerks; down at its mark once the spear is let go; thrust at your face pecking
      const look = Math.floor(t * 1.3), lk = (hsh(look, 3, 1) - 0.5) * 0.9 * (1 - hv) * (1 - pk);
      st.sm = dt ? U.damp(st.sm, lk, 14, dt) : lk;
      const peckK = pk * c01((atk - 0.6) / 0.4);
      neck.rotation.set(lerp(0.05, 0.7, (1 - pk) * (atk > 0.9 && hv > 0.5 ? 1 : 0)) + hv * 0.55 - pk * 0.3 + peckK * 0.85 - fl * 0.3, st.sm * 0.6, 0);
      neck.position.z = 0.17 + peckK * 0.05;
      head.rotation.set(-hv * 0.35 + peckK * 0.25 + pk * -0.2, st.sm * 0.4, Math.sin(t * 0.7) * 0.08);
      jaw.rotation.x = Math.max(0.02, Math.sin(t * 2.1) > 0.97 ? 0.35 : 0) * (1 - pk) + pk * (peckK < 0.6 ? 0.45 : 0.08) + w * 0.25;
      // its feet: tucked back flying with the spear in them; down and forward hovering; open over the mark (the spear falls)
      for (const l of legs) {
        l.hip.rotation.x = lerp(0.95, -0.25, Math.max(hv, pk)) - pk * 0.35;
        l.hip.rotation.z = -l.s * (0.05 + pk * 0.25 + fo * 0.12);
        l.foot.rotation.x = lerp(0.85, -0.55, Math.max(fo, pk * 0.8));
      }
      spear.visible = st.spOn > 0.5;
      { const hx = legs[0].hip.rotation.x; spear.rotation.x = -body.rotation.x * 0.9; spear.position.y = -0.07 - 0.13 * Math.cos(hx) - 0.018 * Math.sin(hx) - 0.03; spear.position.z = -0.005 - 0.13 * Math.sin(hx) + 0.018 * Math.cos(hx); }
      if (dead) {
        // dead: it lies with one wing folded under it, the other half open and limp, the head over, the feet curled
        const k = dead;
        wings[0].sh.rotation.set(0, wings[0].s * 0.5 * k, wings[0].s * -0.35 * k); wings[0].tip.rotation.set(0, wings[0].s * 1.2 * k, 0);
        wings[1].sh.rotation.set(0.2 * k, -wings[1].s * 0.3 * k, wings[1].s * (-0.6 * k + 0.1)); wings[1].tip.rotation.set(0, 0, wings[1].s * -0.4 * k);
        neck.rotation.set(0.9 * k, 0.6 * k, 0); head.rotation.set(0.5 * k, 0.3 * k, 0.6 * k); jaw.rotation.x = 0.3 * k;
        body.rotation.x = 0; body.position.y = 0;
        for (const l of legs) { l.hip.rotation.x = 0.6; l.foot.rotation.x = 1.3; }
        for (const tj of tails) tj.tj.rotation.y = tj.s * 0.15;
        spear.visible = false;
      }
    }
    const model = {
      J: { body, neck, head, jaw, wings, tail, legs, spear }, h: 0.8, r: 0.45, fly: true, fa,
      hits: [{ n: head, r: 0.12, part: 'head', o: V(0, 0.005, 0.04) }, { n: body, r: 0.25, part: 'body', o: V(0, 0, 0) }, { n: wings[0].sh, r: 0.22, part: 'body', o: V(-0.28, 0, -0.06) }, { n: wings[1].sh, r: 0.22, part: 'body', o: V(0.28, 0, -0.06) }],
      orn: { head, back: body, backZ: [0, 0], backY: 0.1 },
      animate(a) {
        const dt = clock(st, a.t || 0), atk = a.atk || 0, t = a.t || 0, w = a.wind || 0;
        // pecking: its atk goes up and down (0.6..1, fieldfoes_a.js); the spear: atk held at 1
        const d = atk - st.prev; if (d && Math.sign(d) !== Math.sign(st.da || d) && atk > 0.5) st.lastRev = t; if (d) st.da = d; st.prev = atk;
        const pecking = atk > 0.5 && t - st.lastRev < 0.35;
        st.pkA = dt ? U.damp(st.pkA, pecking ? 1 : 0, 10, dt) : pecking ? 1 : 0;
        const spearing = atk > 0.97 && !pecking;
        st.spT = spearing ? st.spT + dt : 0;
        // (the spear goes from its feet as it is let fall; it has another a while after)
        if (st.spT > 0.06) st.spOn = 0; else if (atk < 0.05 && w === 0) st.spOn = Math.min(1, st.spOn + dt * 0.4);
        const hover = w > 0 || spearing;
        st.hv = dt ? U.damp(st.hv, hover ? 1 : 0, 6, dt) : hover ? 1 : 0;
        const open = (w > 0 && !pecking ? c01((w - 0.6) / 0.3) : 0) + (spearing ? 1 : 0);
        st.fo = dt ? U.damp(st.fo, Math.min(1, open), 12, dt) : Math.min(1, open);
        pose(a, dt, 0);
      },
      die(e) { const k = sm(c01(e.deathT / 0.6)), f = Math.max(0, 0.6 - e.deathT); pose({ t: e.deathT * 2, atk: 0, wind: 0, flinch: f, mv: 0 }, 0, k); },
    };
    return model;
  };

  // ================================================================ 野犬
  X.PLANCOL.stray = { skin: '#4a4036', sec: '#5c4c36', rough: 0.95, blood: 0x5a0c0c, tex: 'skin' };
  // its coat: dusty grey-brown in patches of darker brown and of grey, mud up the legs and under the belly, darker in the grooves
  // between the ribs; at (ox, oy, oz) in the body as it stands (oy: off the floor)
  const furCol = (ox, oy, oz, groove) => (x, y, z, nx, ny, nz, o) => {
    const X0 = x + ox, Y = y + oy, Z = z + oz, p = 0.5 + (fbm(X0 * 4.5 + 11, Y * 4.5, Z * 4.5) - 0.5) * 1.7, q = vn(X0 * 26, Y * 26 + 5, Z * 26);
    // (grey-brown, the back darker, the belly and the legs paler; patches of dark brown and of grey over it)
    const back = c01((Y - 0.78) / 0.12), pale = c01((0.62 - Y) / 0.2);
    let r = lerp(lerp(0.34, 0.21, back), 0.4, pale * 0.4), g = lerp(lerp(0.31, 0.18, back), 0.36, pale * 0.4), b = lerp(lerp(0.27, 0.15, back), 0.31, pale * 0.4);
    if (p > 0.58) { const k = c01((p - 0.58) * 6); r = lerp(r, 0.13, k); g = lerp(g, 0.105, k); b = lerp(b, 0.085, k); } else if (p < 0.4) { const k = c01((0.4 - p) * 6); r = lerp(r, 0.42, k); g = lerp(g, 0.4, k); b = lerp(b, 0.36, k); }
    const sh = 0.86 + 0.28 * q; r *= sh; g *= sh; b *= sh;
    const mud = c01((0.4 - Y) / 0.3) * (0.6 + 0.4 * q) + Math.max(0, -ny - 0.45) * 0.6 * c01((0.62 - Y) / 0.18);
    const m = Math.min(1, mud) * 0.9; r = lerp(r, 0.13, m); g = lerp(g, 0.1, m); b = lerp(b, 0.075, m);
    const gr = groove ? groove(x, y, z) : 0; r *= 1 - gr; g *= 1 - gr; b *= 1 - gr;
    o[0] = r; o[1] = g; o[2] = b;
  };
  const strayGeo = () => gk('stray', () => {
    const S = SS(), G0 = {};
    // the ribs: grooves between them down the chest's sides
    const ribG = (x, y, z) => (y > -0.2 && y < 0.11 && z > 0.0 && z < 0.36 && Math.abs(x) > 0.05 ? (0.5 - 0.5 * Math.cos((z + 0.015) * Math.PI * 2 / 0.05)) * c01((0.11 - y) / 0.08) * c01((y + 0.2) / 0.06) * c01((Math.abs(x) - 0.05) / 0.04) : 0);
    G0.body = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, -0.03, 0.18, 0.128, 0.195, 0.24);
      d = S.smin(d, S.ell(x, y, z, 0, 0.045, -0.1, 0.09, 0.1, 0.18), 0.07);
      d = S.smin(d, S.ell(x, y, z, 0, 0.03, -0.33, 0.112, 0.13, 0.135), 0.06);
      d = S.smin(d, S.ell(x, y, z, 0, 0.1, 0.37, 0.08, 0.105, 0.11), 0.06);
      d = S.smin(d, S.ell(x, y, z, 0, -0.2, 0.22, 0.045, 0.05, 0.15), 0.04);
      for (const s of [-1, 1]) {
        // shoulder blades
        d = S.smin(d, S.ell(x, y, z, s * 0.085, 0.06, 0.25, 0.035, 0.1, 0.065), 0.03);
        // the hip bones
        d = S.smin(d, S.sph(x, y, z, s * 0.08, 0.115, -0.29, 0.032), 0.025);
        // the thighs' tops
        d = S.smin(d, S.ell(x, y, z, s * 0.09, -0.01, -0.34, 0.05, 0.11, 0.09), 0.04);
      }
      // the spine
      for (let zz = 0.33; zz > -0.44; zz -= 0.058) d = S.smin(d, S.sph(x, y, z, 0, 0.142 + (zz < -0.2 ? 0.012 : 0) + (zz > 0.2 ? 0.02 : 0), zz, 0.019), 0.018);
      d = S.smin(d, S.sph(x, y, z, 0, 0.09, -0.45, 0.034), 0.03);
      return d + 0.0055 * ribG(x, y, z);
    }, [-0.18, -0.3, -0.53], [0.18, 0.24, 0.52], 0.0105, furCol(0, 0.74, 0, (x, y, z) => ribG(x, y, z) * 0.35), 4);
    G0.neck = sculpt((x, y, z) => S.smin(S.cap(x, y, z, 0, -0.02, -0.05, 0, 0.065, 0.13, 0.062), S.ell(x, y, z, 0, 0.04, 0.0, 0.06, 0.056, 0.1), 0.04), [-0.1, -0.1, -0.15], [0.1, 0.14, 0.22], 0.0065, furCol(0, 0.86, 0.45), 6);
    // the head: a narrow skull, a long muzzle with its lips hanging, the nose; the left ear up with its tip folded, the right torn
    const tri = (u, v, w, H) => Math.max(Math.max(-v, v - H), Math.abs(u) - 0.029 * (1 - v / H), Math.abs(w) - 0.006 + 0.0035 * v / H);
    const ear = (x, y, z, s, torn) => {
      const px = x - s * 0.046, py = y - 0.072, pz = z + 0.03, a = 0.42 * s, b = 0.4;
      const u = px * Math.cos(a) - py * Math.sin(a), v0 = px * Math.sin(a) + py * Math.cos(a), v = v0 * Math.cos(b) - pz * Math.sin(b), w = v0 * Math.sin(b) + pz * Math.cos(b), H = 0.082;
      let d;
      if (torn) { d = tri(u, v, w, H); d = Math.max(d, -S.sph(u, v, w, s * 0.024, 0.05, 0, 0.016)); }
      else { const f = 1.3, vv = v - 0.05, v2 = 0.05 + vv * Math.cos(f) - w * Math.sin(f), w2 = vv * Math.sin(f) + w * Math.cos(f); d = Math.min(Math.max(tri(u, v, w, H), v - 0.052), Math.max(tri(u, v2, w2, H), 0.05 - v2)); }
      return d;
    };
    const headCol = furCol(0, 0.95, 0.62);
    G0.head = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.04, -0.01, 0.062, 0.058, 0.08);
      // (the crest at the back of the skull)
      d = S.smin(d, S.sph(x, y, z, 0, 0.062, -0.058, 0.03), 0.03);
      // (the brow falling to the stop)
      d = S.smin(d, S.ell(x, y, z, 0, 0.046, 0.058, 0.045, 0.03, 0.04), 0.025);
      const xm = x / 0.78, ym = y > 0.01 ? 0.01 + (y - 0.01) * 1.25 : y;
      // (the muzzle, narrow and flat on top)
      d = S.smin(d, S.cone(xm, ym, z, 0, 0.012, 0.06, 0, 0.0, 0.192, 0.042, 0.026), 0.02);
      for (const s of [-1, 1]) {
        // (the cheekbones)
        d = S.smin(d, S.ell(x, y, z, s * 0.05, 0.02, 0.03, 0.024, 0.022, 0.042), 0.018);
        // (the lips hanging)
        d = S.smin(d, S.ell(x, y, z, s * 0.02, -0.022, 0.125, 0.02, 0.022, 0.06), 0.012);
        // (the eyes' hollows)
        d = Math.max(d, -S.sph(x, y, z, s * 0.042, 0.042, 0.062, 0.011));
      }
      d = S.smin(d, S.sph(x, y, z, 0, 0.008, 0.196, 0.017), 0.008);
      d = S.smin(d, ear(x, y, z, -1, false), 0.014); d = S.smin(d, ear(x, y, z, 1, true), 0.014);
      return Math.max(d, -(y + 0.044));
    }, [-0.12, -0.06, -0.1], [0.12, 0.22, 0.26], 0.0042, (x, y, z, nx, ny, nz, o) => {
      headCol(x, y, z, nx, ny, nz, o);
      const nose = c01((z - 0.18) / 0.01) * c01((y + 0.012) / 0.02), lip = c01((-0.025 - y) / 0.01) * c01((z - 0.08) / 0.03);
      const k = Math.max(nose, lip * 0.85), gray = c01((z - 0.09) / 0.07) * 0.4;
      o[0] = lerp(lerp(o[0], 0.42, gray), 0.07, k); o[1] = lerp(lerp(o[1], 0.4, gray), 0.06, k); o[2] = lerp(lerp(o[2], 0.37, gray), 0.055, k);
    }, 9);
    G0.jaw = sculpt((x, y, z) => { let d = S.cone(x / 0.85, y, z, 0, 0, 0, 0, -0.006, 0.135, 0.03, 0.018); d = S.smin(d, S.ell(x, y, z, 0, -0.012, 0.03, 0.03, 0.022, 0.05), 0.02); return d; }, [-0.05, -0.05, -0.05], [0.05, 0.04, 0.2], 0.004, (x, y, z, nx, ny, nz, o) => {
      headCol(x, y + 0.02, z + 0.06, nx, ny, nz, o);
      if (ny > 0.55 && y > 0.005) { o[0] = 0.42; o[1] = 0.26; o[2] = 0.23; } else if (y > 0.0) { o[0] *= 0.55; o[1] *= 0.5; o[2] *= 0.5; }
    }, 9);
    const toothCol = (x, y, z, nx, ny, nz, o) => { const k = c01(Math.abs(y) / 0.03); o[0] = lerp(0.78, 0.55, k); o[1] = lerp(0.72, 0.48, k); o[2] = lerp(0.58, 0.36, k); };
    const tooth = (x, y, z, l, r, dn) => paint(xf(new THREE.ConeGeometry(r, l, 5), [x, y + (dn ? -l / 2 : l / 2), z], [dn ? Math.PI : 0, 0, 0]), toothCol);
    G0.teethU = cmerge([tooth(-0.02, -0.034, 0.165, 0.028, 0.0065, true), tooth(0.02, -0.034, 0.165, 0.028, 0.0065, true)].concat([-0.012, -0.004, 0.004, 0.012].map((x) => tooth(x, -0.034, 0.183, 0.01, 0.0035, true)), [-1, 1].map((s) => tooth(s * 0.024, -0.034, 0.128, 0.014, 0.005, true))));
    G0.teethL = cmerge([tooth(-0.016, 0.004, 0.115, 0.022, 0.0055, false), tooth(0.016, 0.004, 0.115, 0.022, 0.0055, false)].concat([-0.009, -0.003, 0.003, 0.009].map((x) => tooth(x, 0.002, 0.13, 0.008, 0.003, false))));
    // a rope about its neck, the end cut and hanging, frayed
    const ropeCol = (x, y, z, nx, ny, nz, o) => { const k = 0.75 + 0.35 * (0.5 + 0.5 * Math.sin(Math.atan2(y, x) * 18 + z * 80)) * vn(x * 50, y * 50, z * 50); o[0] = 0.52 * k; o[1] = 0.45 * k; o[2] = 0.33 * k; };
    const ring = new THREE.TorusGeometry(0.078, 0.011, 6, 22); ring.rotateX(Math.PI / 2 - 0.5);
    const end = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.02, -0.07, 0.035), V(0.035, -0.12, 0.05), V(0.03, -0.17, 0.035), V(0.04, -0.2, 0.02)]), 8, 0.009, 5, false);
    G0.rope = cmerge([paint(xf(ring, [0, 0.02, 0.03]), ropeCol, 8), paint(xf(new THREE.SphereGeometry(0.02, 6, 5), [0.02, -0.055, 0.035]), ropeCol, 8), paint(end, ropeCol, 8)].concat([0, 1, 2, 3].map((i) => paint(xf(new THREE.ConeGeometry(0.004, 0.035, 3), [0.04 + (i - 1.5) * 0.004, -0.215, 0.02 + (i % 2) * 0.005], [Math.PI + (i - 1.5) * 0.2, 0, (i - 1.5) * 0.25]), ropeCol, 8))));
    // the legs: front (upper arm to the elbow; forearm, wrist, pastern, paw) and rear (the thigh to the stifle; the shank bent back to
    // the hock, the long foot down to the paw), toes and black claws, mud up to the knee
    const paw = (S0, x, y, z, d) => {
      d = S.smin(d, S.ell(x, y, z, 0, -0.382 + S0, 0.035, 0.03, 0.02, 0.042), 0.015);
      for (const tx of [-0.02, -0.007, 0.007, 0.02]) { d = S.smin(d, S.sph(x, y, z, tx, -0.389 + S0, 0.067 - Math.abs(tx) * 0.6, 0.012), 0.008); d = S.smin(d, S.cone(x, y, z, tx, -0.39 + S0, 0.072 - Math.abs(tx) * 0.6, tx * 1.1, -0.401 + S0, 0.092 - Math.abs(tx) * 0.6, 0.004, 0.0012), 0.002); }
      return d;
    };
    const clawCol = (base, S0, dz) => (x, y, z, nx, ny, nz, o) => { base(x, y, z, nx, ny, nz, o); if (y < -0.386 + S0 && z + (dz || 0) > 0.07 - Math.abs(x) * 0.6) { o[0] = 0.12; o[1] = 0.11; o[2] = 0.1; } };
    G0.fu = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, -0.005, 0.0, 0.043, 0.11, 0.068);
      d = S.smin(d, S.cone(x, y, z, 0, -0.03, 0.02, 0, -0.245, -0.045, 0.03, 0.024), 0.03);
      return S.smin(d, S.sph(x, y, z, 0, -0.255, -0.062, 0.022), 0.015);
    }, [-0.07, -0.3, -0.1], [0.07, 0.12, 0.09], 0.0055, furCol(0, 0.72, 0.27), 6);
    G0.fl = sculpt((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 0, 0, -0.3, 0.005, 0.022, 0.016); d = S.smin(d, S.ell(x, y, z, 0, -0.06, 0.0, 0.027, 0.07, 0.03), 0.02);
      d = S.smin(d, S.sph(x, y, z, 0, -0.31, 0.006, 0.019), 0.012); d = S.smin(d, S.cap(x, y, z, 0, -0.31, 0.006, 0, -0.415, 0.03, 0.015), 0.012);
      return paw(-0.063, x, y, z, d);
    }, [-0.05, -0.48, -0.05], [0.05, 0.04, 0.12], 0.0045, clawCol(furCol(0, 0.47, 0.24), -0.063), 7);
    G0.ru = sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, -0.035, -0.01, 0.054, 0.13, 0.085);
      d = S.smin(d, S.cone(x, y, z, 0, -0.04, 0.0, 0, -0.225, 0.088, 0.034, 0.025), 0.03);
      return S.smin(d, S.sph(x, y, z, 0, -0.232, 0.092, 0.023), 0.015);
    }, [-0.08, -0.28, -0.11], [0.08, 0.12, 0.13], 0.0055, furCol(0, 0.74, -0.34), 6);
    G0.rl = sculpt((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 0, 0, -0.205, -0.125, 0.025, 0.017); d = S.smin(d, S.ell(x, y, z, 0, -0.065, -0.045, 0.027, 0.075, 0.038), 0.02);
      d = S.smin(d, S.sph(x, y, z, 0, -0.21, -0.13, 0.018), 0.012); d = S.smin(d, S.cap(x, y, z, 0, -0.21, -0.13, 0, -0.455, -0.1, 0.015), 0.012);
      return paw(-0.103, x, y, z + 0.13, d);
    }, [-0.05, -0.52, -0.17], [0.05, 0.04, 0.04], 0.0045, clawCol(furCol(0, 0.51, -0.25), -0.103, 0.13), 7);
    G0.flM = flipX(G0.fl); G0.rlM = flipX(G0.rl); G0.fuM = flipX(G0.fu); G0.ruM = flipX(G0.ru);
    // the tail: thin, hanging; its end ragged
    G0.t1 = sculpt((x, y, z) => S.cap(x, y, z, 0, 0, 0, 0, -0.13, -0.09, 0.026) + 0.002 * vn(x * 90, y * 90, z * 90), [-0.04, -0.17, -0.13], [0.04, 0.04, 0.04], 0.0045, furCol(0, 0.78, -0.5), 8);
    G0.t2 = sculpt((x, y, z) => { let d = S.cone(x, y, z, 0, 0, 0, 0, -0.17, -0.02, 0.02, 0.006); for (let i = 0; i < 5; i++) d = S.smin(d, S.cone(x, y, z, 0, -0.1 - i * 0.012, -0.005, (i - 2) * 0.008, -0.2 - i * 0.005, -0.01, 0.007, 0.001), 0.006); return d; }, [-0.04, -0.24, -0.05], [0.04, 0.03, 0.03], 0.004, furCol(0, 0.6, -0.6), 8);
    return G0;
  });
  B.stray = function (root, M) {
    const DG = strayGeo(), fur = coat(M.skin, 'fur', { roughness: 1 }), rope = coat(M.sec, 'weave', { roughness: 1 });
    // (its colour is all the corners': the fur surface under it is tinted)
    fur.map = null;
    M.tooth.color.set(0xffffff); M.tooth.vertexColors = true; M.tooth.roughness = 0.55; M.tooth.needsUpdate = true;
    M.eye.color.set(0x1a1208); M.eye.emissiveIntensity = 0.22; M.eye.roughness = 0.15;
    const body = joint(root, 0, 0.74, 0); put(body, DG.body, fur);
    const neck = joint(body, 0, 0.1, 0.44); put(neck, DG.neck, fur); put(neck, DG.rope, rope);
    const head = joint(neck, 0, 0.072, 0.14); put(head, DG.head, fur); put(head, DG.teethU, M.tooth);
    for (const s of [-1, 1]) X.mesh(head, G.Props.PG.sph, M.eye, 0.0105, 0.0095, 0.008, s * 0.043, 0.04, 0.066);
    const jaw = joint(head, 0, -0.042, 0.055); put(jaw, DG.jaw, fur); put(jaw, DG.teethL, M.tooth);
    const L = [];
    for (const [x, z, rear] of [[-0.085, 0.27, false], [0.085, 0.27, false], [-0.085, -0.34, true], [0.085, -0.34, true]]) {
      const hip = joint(body, x, rear ? 0.0 : -0.02, z), s = x < 0 ? -1 : 1;
      put(hip, rear ? (s < 0 ? DG.ruM : DG.ru) : (s < 0 ? DG.fuM : DG.fu), fur);
      const kn = joint(hip, 0, rear ? -0.225 : -0.245, rear ? 0.088 : -0.045);
      put(kn, rear ? (s < 0 ? DG.rlM : DG.rl) : (s < 0 ? DG.flM : DG.fl), fur);
      L.push({ hip, kn, rear, s });
    }
    const tail = joint(body, 0, 0.08, -0.46); put(tail, DG.t1, fur);
    const tail2 = joint(tail, 0, -0.13, -0.09); put(tail2, DG.t2, fur);
    const st = { lp: 0, cl: 0, onT: -9, prevA: 0, airT: -9, cr: 0 };
    const fa = { vy: 0 };
    function pose(a, dt, dead) {
      const t = a.t || 0, w = a.wind || 0, fl = a.flinch || 0, lp = st.lp, cl = st.cl, gnaw = st.cr;
      const mv = (a.mv || 0) * (1 - Math.max(lp, cl)), walk = a.walk || 0;
      // a trot: the diagonal pairs together; the head bobbing low; it sniffs standing
      const bob = Math.abs(Math.sin(walk)) * 0.03 * mv;
      body.position.y = 0.74 + bob - w * 0.1 - cl * 0.06 + lp * 0.02 - fl * 0.03;
      body.position.z = -cl * 0.04;
      body.rotation.x = w * 0.13 + gnaw * 0.1 - cl * 0.1 + lp * cl0(-fa.vy * 0.07, -0.55, 0.45) - fl * 0.12 + Math.sin(walk * 2) * 0.02 * mv;
      body.rotation.y = cl * Math.sin(t * 15 + Math.PI) * 0.07;
      body.rotation.z = cl * Math.sin(t * 15 + 1) * 0.04;
      const sniff = (1 - mv) * (1 - w) * (1 - cl) * (1 - lp);
      neck.rotation.x = 0.32 + 0.18 * sniff + Math.sin(t * 0.6) * 0.08 * sniff + w * 0.3 + gnaw * 0.35 + cl * 0.55 - lp * 0.35 - fl * 0.45 + Math.sin(walk * 2 + 0.6) * 0.05 * mv;
      neck.rotation.y = cl * Math.sin(t * 15) * 0.38 + Math.sin(t * 0.45) * 0.2 * sniff;
      head.rotation.x = -0.05 + Math.sin(t * 9) * 0.03 * sniff - w * 0.3 - cl * 0.32 + lp * 0.2 + gnaw * -0.1 - fl * 0.2;
      head.rotation.z = cl * Math.sin(t * 15 + 0.7) * 0.32;
      // the jaw: shut sniffing, a snarl drawn up as it gathers itself, wide at the lunge and in the air, clamped once it has hold
      jaw.rotation.x = 0.04 + w * 0.22 + Math.sin(t * 31) * 0.02 * w + gnaw * 0.62 + lp * 0.45 + cl * 0.05 + (dead ? 0.3 * dead : 0);
      for (const l of L) {
        const p = walk + (l.rear ? (l.s < 0 ? Math.PI : 0) : l.s < 0 ? 0 : Math.PI);
        let hx = -Math.sin(p) * 0.55 * mv, kx = Math.max(0, Math.cos(p)) * (l.rear ? 0.7 : 0.9) * mv;
        // gathered to spring: the hind legs under it, the forelegs bent; in the air: the forelegs folded up under the chest, the hind
        // ones thrown out behind; holding on: braced, the hind legs dug in back, the forelegs set stiff before it
        hx += w * (l.rear ? -0.3 : 0.25); kx += w * (l.rear ? 0.55 : 0.35);
        hx = lerp(hx, l.rear ? 0.95 : -0.75, lp); kx = lerp(kx, l.rear ? 0.15 : 1.75, lp);
        hx = lerp(hx, l.rear ? 0.45 + Math.sin(t * 15 + l.s) * 0.05 : -0.38, cl); kx = lerp(kx, l.rear ? 0.1 : 0.05, cl);
        if (gnaw > 0) { hx = lerp(hx, l.rear ? 0.6 : -0.6, gnaw); kx = lerp(kx, l.rear ? 0.2 : 0.4, gnaw); }
        if (dead) { const k = dead, kick = Math.max(0, 0.7 - (a.t || 0)) * Math.sin((a.t || 0) * 24 + l.s + (l.rear ? 1 : 0)) * 0.5; hx = (l.rear ? 0.35 : -0.35) * k + kick; kx = 0.12 * k; }
        l.hip.rotation.x = hx; l.kn.rotation.x = l.rear ? kx * 1.0 : kx;
        l.hip.rotation.z = l.s * (0.03 + 0.06 * cl);
      }
      // the tail hangs; tucked in as it gathers itself, out behind in the air, swinging a little at a trot
      tail.rotation.x = lerp(lerp(0.15 + 0.35 * w, -0.9, lp), 0.4, cl) + (dead ? 0.3 * dead : 0);
      tail.rotation.y = Math.sin(walk) * 0.25 * mv + Math.sin(t * 0.8) * 0.08;
      tail2.rotation.x = 0.1 + lp * -0.3;
      if (dead) { neck.rotation.set(0.55 * dead, 0, 0); head.rotation.set(0.1 * dead, 0, 0); body.rotation.set(0, 0, 0); body.position.set(0, 0.74, 0); tail.rotation.y = 0; }
    }
    const cl0 = (v, lo, hi) => cl(v, lo, hi);
    const model = {
      J: { body, neck, head, jaw, tail, L }, h: 1.15, r: 0.5, fa, core: { r: 0.25, o: V(0, 0.64, -0.05) },
      hits: [{ n: head, r: 0.15, part: 'head', o: V(0, 0.02, 0.08) }, { n: body, r: 0.27, part: 'body', o: V(0, 0, 0.2) }, { n: body, r: 0.25, part: 'body', o: V(0, 0.02, -0.28) }, { n: neck, r: 0.12, part: 'body', o: V(0, 0.03, 0.05) }],
      orn: { head, back: body, backZ: [-0.3, 0.35], backY: 0.17 },
      animate(a) {
        const dt = clock(st, a.t || 0), atk = a.atk || 0, t = a.t || 0;
        if (Math.abs(fa.vy) > 0.9) st.airT = t;
        if (atk > 0.9 && st.prevA <= 0.9) st.onT = t; st.prevA = atk;
        const leap = atk > 0.5 && t - st.airT < 0.2;
        // (the bite: a lunge with the jaw wide for a moment, then it has hold - fieldfoes_a.js dogBite)
        const lunge = atk > 0.9 && !leap && t - st.onT < 0.16, hold = atk > 0.9 && !leap && !lunge;
        st.lp = dt ? U.damp(st.lp, leap ? 1 : 0, leap ? 16 : 8, dt) : leap ? 1 : 0;
        st.cl = dt ? U.damp(st.cl, hold ? 1 : 0, hold ? 14 : 6, dt) : hold ? 1 : 0;
        st.cr = dt ? U.damp(st.cr, lunge ? 1 : 0, 26, dt) : lunge ? 1 : 0;
        pose(a, dt, 0);
      },
      // dead: down on its side beside where it stood, the legs out (the tip enemies.js gives every body would sink this one's back in
      // the ground: it is undone and done here, about the near side of the ribs)
      die(e) {
        const k = sm(c01(e.deathT / 0.5));
        pose({ t: e.deathT, walk: 0, mv: 0, atk: 0, wind: 0, flinch: 0 }, 0, k);
        root.rotation.z = 1.45 * k; root.position.y = 0;
        body.position.set(0.15 * k, lerp(0.74, 0.06, k), 0);
      },
    };
    return model;
  };

  // ---------------------------------------------------------------- who wears which (they keep their plan: the skills a foe may be given,
  // and the rest keyed on it, stay as they were; only the body is its own)
  const LOOK = { ff_bonecrawler: 'bonespider', ff_crow: 'crow', ff_dog: 'stray' };
  for (const id in LOOK) if (G.ENEMY_BY_ID[id]) G.ENEMY_BY_ID[id].look = LOOK[id];
  const bm0 = E.buildModel;
  E.buildModel = function (def, opts) {
    if (def && def.look && B[def.look] && G.GFX && G.GFX.S && G.GFX.bones) {
      try {
        const m = bm0.call(this, Object.assign({}, def, { plan: def.look, orn: null }), opts), c = m.core && m.hits[m.hits.length - 1];
        // (the core every body is given (enemies.js) is made to fit inside this one: a head is never inside it, out of a shot's reach)
        if (c && c.n === m.inner) { c.r = m.core.r * m.scale * 1.15; c.o.copy(m.core.o); }
        return m;
      } catch (e) { console.warn('fieldbody_a: ' + def.look, e); }
    }
    return bm0.call(this, def, opts);
  };
  // how fast it rises and falls (for the leaps), what it bleeds; its heap while it lies down to rise again
  const EP = E.Enemy.prototype, an0 = EP.animate;
  EP.animate = function (dt) {
    const m = this.model, fa = m && m.fa;
    if (fa) {
      const y = this.pos.y; fa.vy = dt > 0 && fa.py != null ? U.damp(fa.vy, (y - fa.py) / dt, 18, dt) : 0; fa.py = y;
      if (fa.blood != null && this.bloodColor !== fa.blood) this.bloodColor = fa.blood;
    }
    return an0.call(this, dt);
  };
  const rs0 = E.riseShow;
  E.riseShow = function (e, dt, left, T) {
    const r = rs0.apply(this, arguments), m = e && e.model;
    if (m && m.down) { const t = T - left, fall = Math.min(1, t / 0.5), up = U.clamp((t - (T - 0.7)) / 0.7, 0, 1); m.down(fall * (1 - up * up * (3 - 2 * up))); }
    return r;
  };
})();
