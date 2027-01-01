'use strict';
// Bodies of their own for the common foes that go on four legs or two: the hound, the imp, the ogre, the shaman. (Those enemies.js
// builds are balls, rods and boxes melted together joint by joint: seams at every joint, a clay look near by. They are left there, for
// where these cannot be cut.)
//   - A body is one hide over all its bones: cut once a kind (gfx.js distance fields, a colour at every corner: light and dark, bare skin,
//     scars, dirt, all of it near grey so that a variant's colour tints it), its corners given to the bones nearest them, locks of hair
//     and rags with it. What is wet or hard - teeth, gums, tongue, nose, claws - is a second shape on the same bones, the eyes a third:
//     three or four draws a body, where the old ones took a dozen and more.
//   - The joints of the plan (J: body, head, L[i].hip ...) are all still there, under their names, in their places, moved by all that has
//     always moved them (animate, foemotion.js, foemoves_*.js, the falls). They carry the places to be hit; the bones of the hide are
//     worked out from them just before the body is drawn (Rig.update). A leg's two old joints only say where its foot is to be: thigh,
//     shank and foot bend to reach it as such a leg does, the sole flat near the floor.
//   - The marks of a variant (def.orn) are made for each body: grown out of it at places found on its own surface.
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V;
  const GX = () => G.GFX, SS = () => G.GFX.S;
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), sm = (k) => { k = c01(k); return k * k * (3 - 2 * k); };
  const lerp = (a, b, k) => a + (b - a) * k, mix3 = (o, r, g, b, k) => { o[0] += (r - o[0]) * k; o[1] += (g - o[1]) * k; o[2] += (b - o[2]) * k; };
  const hyp = (a, b, c) => Math.sqrt(a * a + b * b + c * c);

  // ---------------------------------------------------------------- noise (the same for every body of a kind)
  const hsh = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const a = lerp(lerp(hsh(i, j, k), hsh(i + 1, j, k), u), lerp(hsh(i, j + 1, k), hsh(i + 1, j + 1, k), u), v);
    const b = lerp(lerp(hsh(i, j, k + 1), hsh(i + 1, j, k + 1), u), lerp(hsh(i, j + 1, k + 1), hsh(i + 1, j + 1, k + 1), u), v);
    return lerp(a, b, w);
  };
  const fbm = (x, y, z) => vn(x, y, z) * 0.55 + vn(x * 2.1 + 7.3, y * 2.1, z * 2.1) * 0.3 + vn(x * 4.3, y * 4.3 + 3.1, z * 4.3) * 0.15;
  const lin = (v) => Math.pow(v > 0 ? v : 0, 2.2);
  // the distance to a line from a to b (and, in SEG.t, how far along)
  const SEG = { t: 0 };
  const seg = (x, y, z, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = c01((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1)); SEG.t = t; return hyp(px - dx * t, py - dy * t, pz - dz * t); };

  // ---------------------------------------------------------------- one shape for a whole body
  // How much of its surroundings a corner sees: asked of the field itself, two steps out along its normal
  const ao = (fn, x, y, z, nx, ny, nz, s) => {
    const a = Math.max(0, s - fn(x + nx * s, y + ny * s, z + nz * s)) / s, t = s * 2.8, b = Math.max(0, t - fn(x + nx * t, y + ny * t, z + nz * t)) / t;
    return 1 - Math.min(0.66, a * 0.36 + b * 0.42);
  };
  // out from a point inside along a way, to where the field ends: [point, normal]
  const skinAt = (fn, p, d, far) => {
    let a = 0, b = far || 0.5; const l = hyp(d[0], d[1], d[2]) || 1, dx = d[0] / l, dy = d[1] / l, dz = d[2] / l, f = (t) => fn(p[0] + dx * t, p[1] + dy * t, p[2] + dz * t);
    for (let t = 0; t < b; t += 0.012) if (f(t) > 0) { b = t; a = Math.max(0, t - 0.012); break; }
    for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (f(m) > 0) b = m; else a = m; }
    const q = [p[0] + dx * b, p[1] + dy * b, p[2] + dz * b], e = 0.004;
    const nx = fn(q[0] + e, q[1], q[2]) - fn(q[0] - e, q[1], q[2]), ny = fn(q[0], q[1] + e, q[2]) - fn(q[0], q[1] - e, q[2]), nz = fn(q[0], q[1], q[2] + e) - fn(q[0], q[1], q[2] - e), n = hyp(nx, ny, nz) || 1;
    return [q, [nx / n, ny / n, nz / n]];
  };
  // A field made into a skin: cells of `cell` metres (tall: so much longer upward, for limbs) between b0 and b1 (open where the box cuts
  // it), asked for only near the surface; then,
  // where two or four cells a side are all but flat (flat: how alike their normals must be), one corner for all of them - the faces go
  // where there is a shape to show. Gives { p, n, ix }
  function carve(fn, b0, b1, cell, flat, tall) {
    const cel = cell * (tall || 1), wide = Math.max(cell, cel), nx = Math.ceil((b1[0] - b0[0]) / cell) + 1, ny = Math.ceil((b1[1] - b0[1]) / cel) + 1, nz = Math.ceil((b1[2] - b0[2]) / cell) + 1, nxy = nx * ny, val = new Float32Array(nxy * nz), X0 = b0[0], Y0 = b0[1], Z0 = b0[2];
    // (a block of 4 a side, then of 2: far from the surface it is filled in with what its middle says)
    const fill = (i, j, k, n) => {
      const h = (n - 1) / 2, d = fn(X0 + (i + h) * cell, Y0 + (j + h) * cel, Z0 + (k + h) * cell), far = Math.abs(d) * 0.72 > (h * 1.7321 + 1.05) * wide, i1 = Math.min(i + n, nx), j1 = Math.min(j + n, ny), k1 = Math.min(k + n, nz);
      if (!far && n === 4) { for (let c = 0; c < 8; c++) { const a = i + (c & 1) * 2, b = j + (c >> 1 & 1) * 2, e = k + (c >> 2) * 2; if (a < nx && b < ny && e < nz) fill(a, b, e, 2); } return; }
      for (let e = k; e < k1; e++) for (let b = j; b < j1; b++) for (let a = i, o = (e * ny + b) * nx + i; a < i1; a++, o++) val[o] = far ? d : fn(X0 + a * cell, Y0 + b * cel, Z0 + e * cell);
    };
    for (let k = 0; k < nz; k += 4) for (let j = 0; j < ny; j += 4) for (let i = 0; i < nx; i += 4) fill(i, j, k, 4);
    const cx = nx - 1, cy = ny - 1, cz = nz - 1, vid = new Int32Array(cx * cy * cz).fill(-1), P = [], N = [], at = [], c = new Float32Array(8);
    for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0, o = (k * ny + j) * nx; i < cx; i++, o++) {
      const a = val[o] < 0; if (a === val[o + 1] < 0 && a === val[o + nx] < 0 && a === val[o + nx + 1] < 0 && a === val[o + nxy] < 0 && a === val[o + nxy + 1] < 0 && a === val[o + nxy + nx] < 0 && a === val[o + nxy + nx + 1] < 0) continue;
      c[0] = val[o]; c[1] = val[o + 1]; c[2] = val[o + nx]; c[3] = val[o + nx + 1]; c[4] = val[o + nxy]; c[5] = val[o + nxy + 1]; c[6] = val[o + nxy + nx]; c[7] = val[o + nxy + nx + 1];
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (let q = 0; q < 12; q++) { const e = EA[q], f = EB[q]; if (c[e] < 0 === c[f] < 0) continue; const t = c[e] / (c[e] - c[f]); sx += (e & 1) + ((f & 1) - (e & 1)) * t; sy += (e >> 1 & 1) + ((f >> 1 & 1) - (e >> 1 & 1)) * t; sz += (e >> 2) + ((f >> 2) - (e >> 2)) * t; n++; }
      const gx = c[1] + c[3] + c[5] + c[7] - c[0] - c[2] - c[4] - c[6], gy = (c[2] + c[3] + c[6] + c[7] - c[0] - c[1] - c[4] - c[5]) * cell / cel, gz = c[4] + c[5] + c[6] + c[7] - c[0] - c[1] - c[2] - c[3], l = hyp(gx, gy, gz) || 1;
      vid[(k * cy + j) * cx + i] = at.length; at.push([i, j, k]); P.push(i + sx / n, j + sy / n, k + sz / n); N.push(gx / l, gy / l, gz / l);
    }
    // the corners drawn together over what is flat (never those where the box cuts it: the next piece begins there)
    let to = new Int32Array(at.length).map((_, i) => i);
    for (const [sh, how] of flat === 0 ? [] : [[1, flat || 0.965], [2, 1 - (1 - (flat || 0.965)) * 0.5]]) {
      const G0 = new Map(); for (let v = 0; v < at.length; v++) { const q = at[v]; if (to[v] !== v || !q[0] || !q[1] || !q[2] || q[0] === cx - 1 || q[1] === cy - 1 || q[2] === cz - 1) continue; const key = ((q[2] >> sh) * 1024 + (q[1] >> sh)) * 1024 + (q[0] >> sh); const L = G0.get(key); if (L) L.push(v); else G0.set(key, [v]); }
      for (const L of G0.values()) {
        if (L.length < 2) continue; let x = 0, y = 0, z = 0; for (const v of L) { x += N[v * 3]; y += N[v * 3 + 1]; z += N[v * 3 + 2]; } const l = hyp(x, y, z) || 1; x /= l; y /= l; z /= l;
        let ok = true; for (const v of L) if (N[v * 3] * x + N[v * 3 + 1] * y + N[v * 3 + 2] * z < how) { ok = false; break; } if (!ok) continue;
        const a = L[0]; let px = 0, py = 0, pz = 0; for (const v of L) { px += P[v * 3]; py += P[v * 3 + 1]; pz += P[v * 3 + 2]; to[v] = a; }
        P[a * 3] = px / L.length; P[a * 3 + 1] = py / L.length; P[a * 3 + 2] = pz / L.length; N[a * 3] = x; N[a * 3 + 1] = y; N[a * 3 + 2] = z;
      }
    }
    const root = (v) => { while (to[v] !== v) v = to[v]; return v; }, nu = new Int32Array(at.length).fill(-1), p = [], ix = [];
    const num = (v) => { v = root(v); if (nu[v] < 0) { nu[v] = p.length / 3; p.push(X0 + P[v * 3] * cell, Y0 + P[v * 3 + 1] * cel, Z0 + P[v * 3 + 2] * cell); } return nu[v]; };
    const tri = (a, b, d) => { if (a !== b && b !== d && a !== d) ix.push(a, b, d); }, VI = (i, j, k) => vid[(k * cy + j) * cx + i];
    const quad = (a, b, d, e, flip) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; a = num(a); b = num(b); d = num(d); e = num(e); if (!flip) { tri(a, d, b); tri(a, e, d); } else { tri(a, b, d); tri(a, d, e); } };
    for (let v = 0; v < at.length; v++) {
      const [i, j, k] = at[v], o = (k * ny + j) * nx + i, in0 = val[o] < 0;
      if (j > 0 && k > 0 && in0 !== val[o + 1] < 0) quad(VI(i, j - 1, k - 1), VI(i, j, k - 1), VI(i, j, k), VI(i, j - 1, k), in0);
      if (i > 0 && k > 0 && in0 !== val[o + nx] < 0) quad(VI(i - 1, j, k - 1), VI(i, j, k - 1), VI(i, j, k), VI(i - 1, j, k), !in0);
      if (i > 0 && j > 0 && in0 !== val[o + nxy] < 0) quad(VI(i - 1, j - 1, k), VI(i, j - 1, k), VI(i, j, k), VI(i - 1, j, k), in0);
    }
    // each corner set on the surface itself, its normal the field's own (four places about it asked)
    const m = p.length / 3, n = new Float32Array(p.length), e = cell * 0.4;
    for (let v = 0; v < m; v++) {
      const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2], a = fn(x + e, y - e, z - e), b = fn(x - e, y - e, z + e), d = fn(x - e, y + e, z - e), f = fn(x + e, y + e, z + e);
      let gx = a - b - d + f, gy = -a - b + d + f, gz = -a + b - d + f; const l = hyp(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; const q = U.clamp((a + b + d + f) / 4, -cell * 0.6, cell * 0.6) * 0.9;
      n[v * 3] = gx; n[v * 3 + 1] = gy; n[v * 3 + 2] = gz; p[v * 3] = x - gx * q; p[v * 3 + 1] = y - gy * q; p[v * 3 + 2] = z - gz * q;
    }
    return { p, n, ix };
  }
  const EA = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3], EB = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7];
  // one of three's own shapes, as carve gives its own
  const plain = (g) => { const P = g.attributes.position, n = P.count; return { p: P.array, n: g.attributes.normal.array, ix: g.index ? g.index.array : Array.from({ length: n }, (_, i) => i) }; };
  // The corners of a body as they are gathered: place, normal, colour, where on its surface's picture, which bones
  class Flesh {
    constructor(bones) { this.bones = bones; this.p = []; this.n = []; this.c = []; this.u = []; this.si = []; this.sw = []; this.ix = []; }
    // the bones a place hangs on: the nearest (by how thick each is), those next to it, by how near they are
    weigh(x, y, z, own) {
      // (apart: [how far off the bones of the trunk and the legs are to be held, how far those of the arms] - an arm hanging close by a flank
      // is no part of it)
      const BN = this.bones, ap = own || (this.apart ? this.apart(x, y, z) : null), far = (b) => seg(x, y, z, b.a, b.b) / b.r + (ap ? ap[b.arm ? 1 : 0] : 0); let i0 = 0, d0 = 1e9;
      for (let i = 0; i < BN.length; i++) { const b = BN[i]; if (!b.a) continue; const d = far(b); if (d < d0) { d0 = d; i0 = i; } }
      const L = [[i0, 1]]; let s = 1;
      for (const j of BN[i0].near) { const b = BN[j]; if (!b.a) continue; const w = Math.exp(-(far(b) - d0) / (b.soft || 0.3)); if (w > 0.03) { L.push([j, w]); } }
      if (L.length > 4) { L.sort((p, q) => q[1] - p[1]); L.length = 4; }
      s = 0; for (const q of L) s += q[1]; for (const q of L) q[1] /= s;
      return L;
    }
    put(L) { for (let k = 0; k < 4; k++) { const q = L[k]; this.si.push(q ? q[0] : 0); this.sw.push(q ? q[1] : 0); } }
    // a skin (carve, plain) joined to it. o: { col(x, y, z, nx, ny, nz, out), uv: how often its surface's picture repeats a metre, up(x, y,
    // z): the hair runs down a limb (not along the body), bone: all of it on one, to: where its middle is put, k: how much larger }. The
    // picture is laid on from the side a face looks to: where that changes the corner is there twice, so that no face has it drawn out
    // between two sides. own: see weigh. soft: shorter normals (an eye that shines less far, see eyes). col is asked before it is moved (to, k, or at: a Matrix4)
    add(g, o) {
      let N = g.n, I = g.ix; const P = g.p, n = P.length / 3, at = new Map(), c = [1, 1, 1], L = new Array(n), C = new Float32Array(n * 3), k = o.uv || 4, t0 = o.to, z0 = o.k || 1, sf = o.soft || 1, Q = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i += 3) {
        o.col(P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2], c); C[i] = lin(c[0]); C[i + 1] = lin(c[1]); C[i + 2] = lin(c[2]);
        for (let q = 0; q < 3; q++) Q[i + q] = P[i + q] * z0 + (t0 ? t0[q] : 0);
      }
      if (o.at) { const m = new THREE.Matrix3().getNormalMatrix(o.at), M = new Float32Array(N); for (let i = 0; i < n * 3; i += 3) { _v.fromArray(Q, i).applyMatrix4(o.at).toArray(Q, i); _v.fromArray(M, i).applyMatrix3(m).normalize().toArray(M, i); } N = M; if (o.at.determinant() < 0) I = Array.from(I, (_, i) => I[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]); }
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3, nx = Math.abs(N[a] + N[b] + N[d]), ny = Math.abs(N[a + 1] + N[b + 1] + N[d + 1]), nz = Math.abs(N[a + 2] + N[b + 2] + N[d + 2]);
        const ax = nx >= ny && nx >= nz ? 0 : ny >= nz ? 1 : 2, up = o.up && o.up((Q[a] + Q[b] + Q[d]) / 3, (Q[a + 1] + Q[b + 1] + Q[d + 1]) / 3, (Q[a + 2] + Q[b + 2] + Q[d + 2]) / 3) ? 1 : 0;
        for (let r = 0; r < 3; r++) {
          const i = I[t + r], key = i * 6 + ax * 2 + up; let j = at.get(key);
          if (j === undefined) {
            j = this.p.length / 3; at.set(key, j); const v = i * 3, x = Q[v], y = Q[v + 1], z = Q[v + 2];
            this.p.push(x, y, z); this.n.push(N[v] * sf, N[v + 1] * sf, N[v + 2] * sf); this.c.push(C[v], C[v + 1], C[v + 2]);
            if (ax === 0) { if (up) this.u.push(z * k, y * k); else this.u.push((y * 0.94 - z * 0.34) * k, (z * 0.94 + y * 0.34) * k); } else if (ax === 1) this.u.push(x * k, z * k); else this.u.push(x * k, y * k);
            this.put(L[i] || (L[i] = o.bone !== undefined ? [[o.bone, 1]] : this.weigh(x, y, z, o.own)));
          }
          this.ix.push(j);
        }
      }
      return this;
    }
    // a lock of hair: a flat three-sided blade in two lengths (three when long), bent. root p, normal n, the way it grows d, length L, width
    // w, droop (how much of a fall it takes toward the floor), c0 / c1 the colours at its root and its tip. o: { flat: it lies on the skin
    // and shows nothing of its under side, twist, bone }
    lock(p, n, d, L, w, droop, c0, c1, o) {
      const l = hyp(d[0], d[1], d[2]) || 1, twist = o && o.twist, B0 = o && o.bone !== undefined ? [[o.bone, 1]] : this.weigh(p[0], p[1], p[2]), i0 = this.p.length / 3, RG = L > 0.11 ? LK3 : LK2, R = RG.length, U3 = o && o.flat ? 2 : 3;
      let ux = d[0] / l, uy = d[1] / l, uz = d[2] / l, x = p[0] - n[0] * w * 0.5, y = p[1] - n[1] * w * 0.5, z = p[2] - n[2] * w * 0.5;
      // (across it: at right angles to its way and the skin's normal, turned a little)
      let sx = uy * n[2] - uz * n[1], sy = uz * n[0] - ux * n[2], sz = ux * n[1] - uy * n[0], s = hyp(sx, sy, sz); if (s < 1e-3) { sx = 1; sy = 0; sz = 0; s = 1; } sx /= s; sy /= s; sz /= s;
      if (twist) { const ct = Math.cos(twist), st = Math.sin(twist); sx = sx * ct + n[0] * st; sy = sy * ct + n[1] * st; sz = sz * ct + n[2] * st; }
      const v0 = hsh(Math.round(p[0] * 997), Math.round(p[1] * 991), Math.round(p[2] * 983)); let was = 0;
      const one = (px, py, pz, nx, ny, nz, k, u, v) => { const m = hyp(nx, ny, nz) || 1; if (this.al) this.al.push(0.85 * (1 - k) * (1 - k)); this.p.push(px, py, pz); this.n.push(nx / m, ny / m, nz / m); this.c.push(lin(lerp(c0[0], c1[0], k)), lin(lerp(c0[1], c1[1], k)), lin(lerp(c0[2], c1[2], k))); this.u.push(u, v); this.put(B0); };
      for (let r = 0; r <= R; r++) {
        const t = r < R ? RG[r][0] : 1, st = (t - was) * L; was = t; x += ux * st; y += uy * st; z += uz * st; uy -= droop * (t + 0.15); const q = hyp(ux, uy, uz) || 1; ux /= q; uy /= q; uz /= q;
        // (its upper side, at right angles to its way: near the skin's normal)
        let ax = sy * uz - sz * uy, ay = sz * ux - sx * uz, az = sx * uy - sy * ux; if (ax * n[0] + ay * n[1] + az * n[2] < 0) { ax = -ax; ay = -ay; az = -az; }
        const v = v0 + t * L * 4, bx = ax * 0.6 + n[0] * 0.5, by = ay * 0.6 + n[1] * 0.5, bz = az * 0.6 + n[2] * 0.5;
        if (r < R) {
          const h = w * RG[r][1]; one(x - sx * h, y - sy * h, z - sz * h, bx - sx * 0.7, by - sy * 0.7, bz - sz * 0.7, t, v0, v); one(x + ax * h * 0.5, y + ay * h * 0.5, z + az * h * 0.5, bx, by, bz, t, v0 + h * 4, v); one(x + sx * h, y + sy * h, z + sz * h, bx + sx * 0.7, by + sy * 0.7, bz + sz * 0.7, t, v0 + h * 8, v);
          if (r) { const a = i0 + (r - 1) * 3, b = i0 + r * 3; for (let q2 = 0; q2 < U3; q2++) { const e = (q2 + 1) % 3; this.ix.push(a + q2, b + q2, a + e, a + e, b + q2, b + e); } }
        } else { one(x, y, z, ax, ay, az, 1, v0 + 0.02, v); const a = i0 + (R - 1) * 3, e = i0 + R * 3; this.ix.push(a, e, a + 1, a + 1, e, a + 2); if (U3 > 2) this.ix.push(a + 2, e, a); }
      }
      // (wound the right way: its first face looks out)
      const T = this.ix, m = T.length, f = (R - 1) * U3 * 6 + U3 * 3, P = this.p, a = T[m - f] * 3, b = T[m - f + 1] * 3, c = T[m - f + 2] * 3, X1 = P[b] - P[a], Y1 = P[b + 1] - P[a + 1], Z1 = P[b + 2] - P[a + 2], X2 = P[c] - P[a], Y2 = P[c + 1] - P[a + 1], Z2 = P[c + 2] - P[a + 2];
      if ((Y1 * Z2 - Z1 * Y2) * this.n[a] + (Z1 * X2 - X1 * Z2) * this.n[a + 1] + (X1 * Y2 - Y1 * X2) * this.n[a + 2] < 0) for (let i = m - f; i < m; i += 3) { const q = T[i + 1]; T[i + 1] = T[i + 2]; T[i + 2] = q; }
      return this;
    }
    // gain: under 1 lifts what is dark in its colours (a body to be made out where nothing lights it), and leaves white white
    done() {
      const gn = this.gain; if (gn) for (let i = 0; i < this.c.length; i++) if (this.c[i] < 1) this.c[i] = Math.pow(this.c[i], gn);
      const g = new THREE.BufferGeometry(), n = this.p.length / 3, f = (a, s) => new THREE.BufferAttribute(new Float32Array(a), s);
      g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); const al = this.al, c = this.c;
      if (al) { const q = []; for (let i = 0; i < n; i++) q.push(c[i * 3], c[i * 3 + 1], c[i * 3 + 2], al[i]); g.setAttribute('color', f(q, 4)); } else g.setAttribute('color', f(c, 3));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.si), 4)); g.setAttribute('skinWeight', f(this.sw, 4));
      g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.ix) : new Uint16Array(this.ix), 1)); g.computeBoundingBox(); g.computeBoundingSphere();
      return g;
    }
  }

  const LK2 = [[0, 1], [0.5, 0.78]], LK3 = [[0, 1], [0.38, 0.92], [0.74, 0.55]];

  // the way a lock lies along the skin: the way w with what of it leaves the skin taken off, lifted by up
  const lay = (n, w, up) => { const d = n[0] * w[0] + n[1] * w[1] + n[2] * w[2], x = w[0] - n[0] * d, y = w[1] - n[1] * d, z = w[2] - n[2] * d, l = hyp(x, y, z) || 1; return [x / l + n[0] * up, y / l + n[1] * up, z / l + n[2] * up]; };

  // ---------------------------------------------------------------- the bones
  // Every bone lies, as the hide was cut, along no turn at all (its frame the body's own, moved to its place `at`): how it is now is a
  // turn Q and a place, and what the hide needs is the one after the other's undoing.
  const ID = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = V(), _w = V(), _m = new THREE.Matrix4();
  class Rig extends THREE.Skeleton {
    constructor(bones, solve) {
      const n = bones.length, b = [], inv = []; for (let i = 0; i < n; i++) { b.push(BONE); inv.push(ID); }
      super(b, inv); this.kit = bones; this.solve = solve; this.T = null;
      this.pos = bones.map((q) => V(q.at[0], q.at[1], q.at[2])); this.rot = bones.map(() => new THREE.Quaternion());
      this.still();
    }
    still() { for (let i = 0; i < this.kit.length; i++) { this.pos[i].fromArray(this.kit[i].at); this.rot[i].identity(); this.set(i); } }
    // bone i's row of the table, from its place and its turn
    set(i) {
      const q = this.rot[i], p = this.pos[i], a = this.kit[i].at, o = i * 16, M = this.boneMatrices, x = q.x, y = q.y, z = q.z, w = q.w;
      const r0 = 1 - 2 * (y * y + z * z), r1 = 2 * (x * y + z * w), r2 = 2 * (x * z - y * w), r4 = 2 * (x * y - z * w), r5 = 1 - 2 * (x * x + z * z), r6 = 2 * (y * z + x * w), r8 = 2 * (x * z + y * w), r9 = 2 * (y * z - x * w), r10 = 1 - 2 * (x * x + y * y);
      M[o] = r0; M[o + 1] = r1; M[o + 2] = r2; M[o + 3] = 0; M[o + 4] = r4; M[o + 5] = r5; M[o + 6] = r6; M[o + 7] = 0; M[o + 8] = r8; M[o + 9] = r9; M[o + 10] = r10; M[o + 11] = 0;
      M[o + 12] = p.x - (r0 * a[0] + r4 * a[1] + r8 * a[2]); M[o + 13] = p.y - (r1 * a[0] + r5 * a[1] + r9 * a[2]); M[o + 14] = p.z - (r2 * a[0] + r6 * a[1] + r10 * a[2]); M[o + 15] = 1;
    }
    // (three asks for it once a frame a body is drawn in, the places of all its joints made up already)
    update() { if (this.solve) { this.solve(this); for (let i = 0; i < this.kit.length; i++) this.set(i); } if (this.boneTexture) this.boneTexture.needsUpdate = true; }
  }
  const BONE = new THREE.Bone();
  // where a joint of the body is and how it is turned, in the frame of the body's inner group: into p, q (its own chain up to `top`)
  const where = (o, top, p, q) => {
    p.copy(o.position); q.copy(o.quaternion);
    for (let u = o.parent; u && u !== top; u = u.parent) { p.multiply(u.scale).applyQuaternion(u.quaternion).add(u.position); q.premultiply(u.quaternion); }
  };
  // the turn that brings the way `d0` (as cut), carried by the turn `q`, on to `d1`: into out
  const aim = (d0, d1, q, out) => { _v.copy(d0).normalize().applyQuaternion(q); _w.copy(d1).normalize(); return out.setFromUnitVectors(_v, _w).multiply(q); };
  // Two lengths a, b from H to F, the joint between them toward `pole` (a way): into K. (Too far: straight at it)
  const _d = V(), _p = V();
  const bend = (H, F, a, b, pole, K) => {
    _d.copy(F).sub(H); let D = _d.length(); _d.multiplyScalar(1 / (D || 1)); D = Math.min(D, (a + b) * 0.999); D = Math.max(D, Math.abs(a - b) * 1.02);
    const x = (a * a - b * b + D * D) / (2 * D), h = Math.sqrt(Math.max(0, a * a - x * x)); _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
    return K.copy(H).addScaledVector(_d, x).addScaledVector(_p, h);
  };

  // A list of bones made: f is given b(name, place, the line its flesh lies along (a, b), how thick that is, the names of those beside it,
  // how softly it goes over into them)
  const kit = (f) => { const L = [], id = {}; f((k, at, a, b, r, near, soft) => { id[k] = L.length; L.push({ k, at, a, b, r, near: near || [], soft, arm: /^[ulh]\d/.test(k) }); }); for (const q of L) q.near = q.near.map((k) => id[k]); L.id = id; return L; };
  const side = (p, s) => [p[0] * s, p[1], p[2]], way = (a, b) => V(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const NOTURN = new THREE.Quaternion(), _K = V(), _u = V(), _f = V(), _e = new THREE.Euler(), _up = V();
  // how flat a sole lies: near the floor, and only while the body stands (q its turn)
  const flatness = (lift, high, q) => (1 - sm((lift - 0.01) / high)) * sm((_up.set(0, 1, 0).applyQuaternion(q).y - 0.35) / 0.4);
  // two bones a, b and what hangs at their end, c: from H to F, bent toward pole. D: their ways as cut, la, lb their lengths, q the turn
  // of what they hang on
  const two = (R, a, b, c, H, F, q, D, la, lb, pole) => {
    const P = R.pos, Q = R.rot; bend(H, F, la, lb, pole, _K); P[a].copy(H); aim(D[0], _u.copy(_K).sub(H), q, Q[a]); P[b].copy(_K); _f.copy(F).sub(_K).normalize(); aim(D[1], _f, Q[a], Q[b]); P[c].copy(_K).addScaledVector(_f, lb);
  };
  // the hind leg of a beast: thigh a, shank b, the long foot c, the toes t; n = { ra, rb, rc } their lengths. The long foot goes along
  // with the thigh. flat: how far the toes lie on the floor; curl: how far they hang when not
  const goat = (R, a, b, c, t, H, F, q, D, n, pole, flat, curl) => {
    const P = R.pos, Q = R.rot; bend(H, F, n.ra + n.rc, n.rb, pole, _K); _u.copy(_K).sub(H).normalize(); P[a].copy(H); aim(D[0], _u, q, Q[a]); P[b].copy(H).addScaledVector(_u, n.ra);
    _f.copy(F).sub(_K).normalize(); P[c].copy(P[b]).addScaledVector(_f, n.rb); aim(D[1], _f, Q[a], Q[b]); aim(D[2], _u, Q[b], Q[c]); P[t].copy(P[c]).addScaledVector(_u, n.rc); toes(R, c, t, flat, curl);
  };
  const toes = (R, c, t, flat, curl) => { const Q = R.rot; Q[t].copy(Q[c]).slerp(NOTURN, flat); if (flat < 1) Q[t].multiply(_q.setFromEuler(_e.set(curl * (1 - flat), 0, 0))); };
  // where such a leg stands as it is cut: [stifle, hock] of a leg from H to F
  const goatAt = (H, F, n, pole) => { const h = V(H[0], H[1], H[2]), f = V(F[0], F[1], F[2]); bend(h, f, n.ra + n.rc, n.rb, V(pole[0], pole[1], pole[2]), _K); _u.copy(_K).sub(h).normalize(); return [h.clone().addScaledVector(_u, n.ra).toArray(), f.clone().addScaledVector(_u, -n.rc).toArray()]; };
  const twoAt = (H, F, la, lb, pole) => bend(V(H[0], H[1], H[2]), V(F[0], F[1], F[2]), la, lb, V(pole[0], pole[1], pole[2]), V()).toArray();
  // bone k where bone p carries it, turned on by (x, y, z)
  const hangOn = (R, k, p, x, y, z) => { const a = R.kit[k].at, b = R.kit[p].at; R.pos[k].set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).applyQuaternion(R.rot[p]).add(R.pos[p]); R.rot[k].setFromEuler(_e.set(x || 0, y || 0, z || 0)).premultiply(R.rot[p]); };

  // a sheet of n by m, its two sides (pt(i, j, side)), smooth over each
  const sheet = (pt, n, m, turned) => {
    const P = [], I = []; for (const sd of [1, -1]) { const o = P.length; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) P.push(pt(i, j, sd)); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i, b = a + 1, c = b + n + 1, d = a + n + 1; if ((sd > 0) !== !!turned) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); } }
    const g = new THREE.BufferGeometry().setFromPoints(P); g.setIndex(I); g.computeVertexNormals(); return g;
  };
  // An ear: a hollow blade, H high, w broad, its edge torn where cut(u, height) says (u -1..1 across)
  const ear = (H, w0, cup, cut) => {
    const N = 6, R = 4, pt = (i, j, side) => { const v = j / R, u = (i / N) * 2 - 1, h = H * cut(u, i), w = w0 * Math.pow(1 - v, 0.62) * (1 + 0.35 * v); return V(u * w, v * h, (u * u * 0.9 - 0.3) * w * cup + side * 0.0035 * (1 - v)); };
    return sheet(pt, N, R, false);
  };
  // a rag: o wide, l long, hung from the row of places A (its upper edge), falling along d, its lower edge torn; both its sides. at(u, v):
  // moved so far out (its folds)
  const rag = (A, d, l, rows, seed, fold) => {
    const n = A.length - 1, pt = (i, j, sd) => { const v = j / rows, a = A[i], L = l * (0.62 + 0.38 * hsh(i, seed, 3)) * (hsh(i, seed, 9) > 0.8 ? 0.6 : 1), o = fold ? fold(i / n, v) : [0, 0, 0]; return V(a[0] + d[0] * v * L + o[0], a[1] + d[1] * v * L + o[1], a[2] + d[2] * v * L + o[2] + sd * 0.002); };
    return sheet(pt, n, rows, true);
  };

  // ---------------------------------------------------------------- a hide on its bones
  const NOHIT = () => {}, puffs = new Map(), boned = new Map();
  // the same shape a little fuller (d metres out along its normals): for what is laid over a hide
  const fuller = (g, d) => {
    let L = puffs.get(g); if (!L) puffs.set(g, (L = {})); const k = Math.round(d * 1000); if (L[k]) return L[k];
    const o = new THREE.BufferGeometry(), P = g.attributes.position.array, N = g.attributes.normal.array, A = new Float32Array(P.length); for (let i = 0; i < A.length; i++) A[i] = P[i] + N[i] * d;
    for (const a in g.attributes) o.setAttribute(a, g.attributes[a]); o.setAttribute('position', new THREE.BufferAttribute(A, 3)); o.setIndex(g.index); o.boundingBox = g.boundingBox; o.boundingSphere = g.boundingSphere; return (L[k] = o);
  };
  // the coats of vfx.js (frost, poison) know nothing of bones: the same ones, on them (the values they are given are shared)
  const onBones = (m) => {
    if (!m || !m.isShaderMaterial || /skinning_vertex/.test(m.vertexShader)) return m;
    let c = boned.get(m); if (c) return c;
    c = m.clone(); c.uniforms = m.uniforms;
    c.vertexShader = '#include <common>\n#include <skinning_pars_vertex>\n' + m.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, 'void main() { vec3 transformed = position; vec3 objectNormal = normal;\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <skinning_vertex>\n').replace(/normalize\(mat3\(modelMatrix\) \* normal\)/g, 'normalize(mat3(modelMatrix) * objectNormal)').replace(/vec4\(position, 1\.0\)/g, 'vec4(transformed, 1.0)');
    boned.set(m, c); return c;
  };
  if (G.vfx) G.vfx.onBones = onBones;   // (a long skirt's rime: avatar.js Cloth)
  class Hide extends THREE.SkinnedMesh {
    constructor(g, m, rig, ball) {
      super(g, m); this.bindMode = 'detached'; if (!rig) return;
      this.bind(rig, ID); this.wear(g, ball);
    }
    wear(g, ball) { this.boundingBox = g.boundingBox; this.boundingSphere = ball || g.boundingSphere; this.raycast = NOHIT; this.castShadow = true; }
    computeBoundingBox() { if (!this.boundingBox) this.boundingBox = this.geometry.boundingBox; }
    computeBoundingSphere() { if (!this.boundingSphere) this.boundingSphere = this.geometry.boundingSphere; }
    // What is laid over a body's parts by others - the rime of the frozen, the outline of a hunted foe (enemies.js coat, markTarget), the
    // mark of 標的指定 (vfx.js) - comes as a plain mesh of the same shape, a little larger: here it is given the same bones
    add(o) {
      if (o && o.isMesh && !o.isSkinnedMesh && o.geometry === this.geometry && this.skeleton) {
        const d = (o.scale.x - 1) * 0.28, ray = o.raycast, cast = o.castShadow;
        Object.setPrototypeOf(o, Hide.prototype); o.isSkinnedMesh = true; o.type = 'SkinnedMesh'; o.bindMode = 'detached'; o.bindMatrix = new THREE.Matrix4(); o.bindMatrixInverse = new THREE.Matrix4(); o.skeleton = this.skeleton;
        if (d > 1e-4) { o.geometry = fuller(this.geometry, d); o.scale.setScalar(1); } o.material = onBones(o.material); o.wear(this.geometry, this.boundingSphere); o.raycast = ray; o.castShadow = cast;
      }
      return super.add.apply(this, arguments);
    }
  }

  // ---------------------------------------------------------------- the surfaces (gfx.js bakes them at their first asking): pale, to be tinted by the
  // colours at the corners and by the variant's own
  const SKINS = {
    // a coarse short pelt, lying down along v in locks that lap over one another
    fa_pelt: [512, 0.85, `
float faH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 faTuft(vec2 uv, vec2 n, float sd){
  vec2 p = uv * n; float best = 0., al = 0.;
  for (int j = -2; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = floor(p) + vec2(float(i), float(j)), w = mod(c, n); float a = faH(w + sd), b = faH(w + sd + 17.3), e = faH(w + sd + 41.9);
    vec2 r = c + vec2(.2 + .6 * a, 1. + .8 * b); float t = (r.y - p.y) / (1.3 + .8 * e); if (t < 0. || t > 1.) continue;
    float x = p.x - r.x - (a - .5) * .9 * t * t, s = 1. - abs(x) / max(.62 * pow(1. - t, .55) * smoothstep(0., .18, t + .08), .001); if (s <= 0.) continue;
    float q = (.35 + .65 * t) * (.4 + .6 * sqrt(s)) + e * .25; if (q > best) { best = q; al = t; }
  }
  return vec2(best, al);
}
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv + vec2((fbm(uv, 4., 3.) - .5) * .05, 0.), a = faTuft(q, vec2(15., 8.), 1.), b = faTuft(q, vec2(31., 15.), 5.);
  float s1 = vnA(vec2(q.x * 224., q.y * 18.), vec2(224., 18.), 1.), s2 = vnA(vec2(q.x * 420., q.y * 36.), vec2(420., 36.), 2.), w = fbm(uv, 3., 4.);
  h = .2 + a.x * .34 + b.x * .16 + (s1 - .5) * .16 + (s2 - .5) * .12;
  col = S(vec3(.6 + a.x * .13 + b.x * .07 + (s1 - .5) * .13 + (s2 - .5) * .1 + (w - .5) * .22 + a.y * .05));
  rough = .92 + (s1 - .5) * .12; metal = 0.;
}`],
    // bare skin, old and dry: a net of fine creases, long wrinkles across it, pores, blotches, a vein here and there
    fa_hide: [512, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv + vec2(fbm(uv, 5., 1.) - .5, fbm(uv, 5., 2.) - .5) * .045; vec3 a = voro(q, 21., 3.), b = voro(q, 47., 6.);
  float ea = smoothstep(.0, .16, a.y - a.x), eb = smoothstep(.0, .2, b.y - b.x), wr = smoothstep(.72, .96, ridge(uv, 4., 5.)), fw = smoothstep(.7, .95, ridge(q, 9., 8.)), n1 = fbm(uv, 4., 7.), n2 = fbm(uv, 14., 9.), pore = smoothstep(.8, .93, vnoise(uv * 128., 128., 4.)), ve = smoothstep(.86, .97, ridge(uv, 3., 21.));
  h = .5 + ea * .085 + eb * .07 - wr * .2 - fw * .09 - pore * .07 + (n2 - .5) * .12 + ve * .1;
  col = S(vec3(.79 + (n1 - .5) * .26 + (n2 - .5) * .14) * (.91 + .09 * ea) * (1. - wr * .22) * (1. - pore * .16) * vec3(1. - ve * .1, 1. - ve * .08, 1.));
  rough = .7 + (n2 - .5) * .3 + (1. - ea) * .1 - ve * .08; metal = 0.;
}`],
    // coarse cloth, long worn and never washed: thick and thin threads, holes of light where it is through, stains
    fa_sack: [512, 0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv + vec2(fbm(uv, 6., 1.) - .5, fbm(uv, 6., 2.) - .5) * .02; float n = 64., tx = vnA(vec2(q.x * n, q.y * 9.), vec2(n, 9.), 1.), ty = vnA(vec2(q.x * 9., q.y * n), vec2(9., n), 2.);
  float wx = abs(sin(q.x * n * 3.14159)), wy = abs(sin(q.y * n * 3.14159)), ov = mod(floor(q.x * n) + floor(q.y * n), 2.), th = mix(wx * (.75 + .5 * tx), wy * (.75 + .5 * ty), ov), n1 = fbm(uv, 3., 5.), n2 = fbm(uv, 12., 6.), st = smoothstep(.52, .75, fbm(uv, 2., 9.));
  h = .4 + th * .3 + (n2 - .5) * .2; col = S(vec3(.7 + (th - .5) * .16 + (n1 - .5) * .3 + (n2 - .5) * .14) * (1. - st * .3)); rough = .95; metal = 0.;
}`],
  };
  for (const k in SKINS) if (GX() && GX().EXSRC && !GX().EXSRC[k]) GX().EXSRC[k] = SKINS[k];

  // ---------------------------------------------------------------- what is grown out of a body: horn, thorn, crystal, plates, burning cracks
  // One material for all of a body's marks (enemies.js ornMat, so that what tints a foe tints them too): its colour and how far it glows
  // are at the corners (a corner black there gives no light: the scorched edge of a crack)
  const ornLook = (m, kind) => {
    // (the rags of a shadow thin out to nothing at their ends: see-through, by a fourth part of the corner's colour)
    m.vertexColors = true; m.color.set(0xffffff); m.transparent = kind === 'wisps'; m.depthWrite = kind !== 'wisps'; m.opacity = 1; const g = GLOW[kind]; if (g) { m.emissive.set(g[0]); m.emissiveIntensity = g[1]; } if (kind === 'horns') m.roughness = 0.62;
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float faG = max(vColor.r, max(vColor.g, vColor.b)); totalEmissiveRadiance *= smoothstep(0.3, 1.0, faG); }'); };
    m.customProgramCacheKey = () => 'faOrn'; m.needsUpdate = true; return m;
  };
  const GLOW = { ember: [0xff4a10, 1.5], sparks: [0xffd98a, 0.85], abyss: [0xa00814, 0.9], wisps: [0x2a1840, 0.35], ice: [0x0c1a24, 1], crystal: [0x16345e, 0.7], spikes: [0x1a2204, 0.8], horns: [0x000000, 0], bones: [0x000000, 0] };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hyp(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  // a thing that tapers from root p along d: horn, thorn, claw, a splinter of ice. o: { n: sides, s: lengths, curl: added to its way at
  // every length, pow: how it thins, ring: how far its rings stand out, cut: its tip broken off (of its breadth), sharp: straight-sided to
  // near its tip (a crystal), col(t, side): its colour, bone / w: what it hangs on, z: flatter one way }
  Flesh.prototype.spike = function (p, d, L, r, o) {
    const n = o.n || 5, S = o.s || 3, W = o.w || (o.bone !== undefined ? [[o.bone, 1]] : this.weigh(p[0], p[1], p[2])), cl = o.curl, i0 = this.p.length / 3; d = unit(d);
    let u = unit(Math.abs(d[1]) < 0.9 ? cross([0, 1, 0], d) : cross([1, 0, 0], d)), q = mad(p, d, -r * (o.sink === undefined ? 0.8 : o.sink)), was = 0;
    for (let i = 0; i <= S; i++) {
      const t = o.sharp ? (i < S ? (i / (S - 1)) * o.sharp : 1) : i / S; q = mad(q, d, (t - was) * L); was = t; if (cl && i) { d = unit(mad(d, cl, 1)); u = unit(mad(u, d, -(u[0] * d[0] + u[1] * d[1] + u[2] * d[2]))); }
      const v = cross(d, u), last = i === S, R = last ? (o.cut ? r * o.cut : r * 0.02) : r * (o.sharp ? 1 - 0.18 * t : Math.pow(1 - t, o.pow || 0.8)) * (o.ring ? 1 + (i % 2 ? o.ring : -o.ring * 0.4) : 1);
      for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832 + (o.turn || 0), ca = Math.cos(a), sa = Math.sin(a) * (o.z || 1), m = [u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa, u[2] * ca + v[2] * sa], c = o.col(t, k / n), nn = unit(mad(m, d, last && !o.cut ? 1.2 : 0.25)); this.p.push(q[0] + m[0] * R, q[1] + m[1] * R, q[2] + m[2] * R); this.n.push(nn[0], nn[1], nn[2]); this.c.push(lin(c[0]), lin(c[1]), lin(c[2])); this.u.push(k / n, t * L * 4); this.put(W); }
      if (i) for (let k = 0; k < n; k++) { const a = i0 + (i - 1) * n + k, b = i0 + (i - 1) * n + (k + 1) % n; this.ix.push(a, b, a + n, b, b + n, a + n); }
    }
    if (o.cut) { const e = i0 + S * n; for (let k = 1; k < n - 1; k++) this.ix.push(e, e + k, e + k + 1); }
    return this;
  };
  // a crack or a vein along the skin through the places P ([place, normal]): burning in the middle, scorched at its sides. w its breadth,
  // hot / warm: the colours of its middle and next to it
  Flesh.prototype.crack = function (P, w, hot, warm, rise, rim) {
    const i0 = this.p.length / 3, m = P.length - 1, X = [[-1, -0.004, 0], [-0.45, 0.0075, 1], [0, 0.0055, 2], [0.45, 0.0075, 1], [1, -0.004, 0]];
    P.forEach(([p, n], i) => {
      const a = P[Math.max(0, i - 1)][0], b = P[Math.min(m, i + 1)][0], s = unit(cross(unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), n)), k = w * (0.25 + 0.75 * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * (1 - i / m)) * 0.97), 0.7)) * (0.75 + 0.5 * hsh(i, m, 5)), W = this.weigh(p[0], p[1], p[2]);
      for (const [e, up, c] of X) { const q = mad(mad(p, s, e * k), n, up + (rise || 0)), C = c === 2 ? hot : c === 1 ? warm : rim || [0.05, 0.035, 0.03]; this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); this.c.push(lin(C[0]), lin(C[1]), lin(C[2])); this.u.push(e, i * 0.2); this.put(W); }
      if (i) for (let j = 0; j < 4; j++) { const f = i0 + (i - 1) * 5 + j; this.ix.push(f, f + 1, f + 5, f + 1, f + 6, f + 5); }
    });
    return this;
  };
  // a swelling on the skin at p, n: a boil, a lump of moss. r across, h high, col(t): from its foot to its top
  Flesh.prototype.lump = function (p, n, r, h, sides, col, rough) {
    const i0 = this.p.length / 3, u = unit(Math.abs(n[1]) < 0.9 ? cross([0, 1, 0], n) : cross([1, 0, 0], n)), v = cross(n, u), W = this.weigh(p[0], p[1], p[2]), R = [[1.12, -0.18], [0.92, 0.34], [0.55, 0.82]];
    R.forEach(([a, b], i) => { for (let k = 0; k < sides; k++) { const f = (k / sides) * 6.2832 + i * 0.3, j = 1 + (hsh(k, i, Math.round(p[2] * 777)) - 0.5) * (rough || 0.2), m = [u[0] * Math.cos(f) + v[0] * Math.sin(f), u[1] * Math.cos(f) + v[1] * Math.sin(f), u[2] * Math.cos(f) + v[2] * Math.sin(f)], q = mad(mad(p, m, r * a * j), n, h * b * j), nn = unit(mad(m, n, 0.3 + i * 0.8)), c = col(b); this.p.push(q[0], q[1], q[2]); this.n.push(nn[0], nn[1], nn[2]); this.c.push(lin(c[0]), lin(c[1]), lin(c[2])); this.u.push(q[0] * 8, q[2] * 8); this.put(W); if (i) { const e = i0 + (i - 1) * sides + k, g = i0 + (i - 1) * sides + (k + 1) % sides; this.ix.push(e, g, e + sides, g, g + sides, e + sides); } } });
    const c = col(1), q = mad(p, n, h), e = i0 + 2 * sides, tip = this.p.length / 3; this.p.push(q[0], q[1], q[2]); this.n.push(n[0], n[1], n[2]); this.c.push(lin(c[0]), lin(c[1]), lin(c[2])); this.u.push(q[0] * 8, q[2] * 8); this.put(W); for (let k = 0; k < sides; k++) this.ix.push(e + k, e + (k + 1) % sides, tip);
    return this;
  };
  // The marks of one kind of variant for one body. K: { bones, big: how large it is beside the hound, at(t, a): [place, normal] on its
  // skin, t along its back from the neck (0) to the end (1), a how far round from the ridge (radians, left +), horns: [[place, way, bone]],
  // up: it stands on two legs (some of its marks are to be seen from before),
  // brow: [place, normal, bone] for a mask of bone, back: the way things on it lean, hang: places for what trails from it }
  const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const marks = (kind, K) => {
    const F = new Flesh(K.bones), g = K.big || 1, rn = (i, k) => hsh(i, k, 991), B0 = K.back || [0, 0, -1], UP = K.up;
    const vein = (t, a, dt, da, n, w, hot, warm, seed, fork) => {
      const P = []; for (let i = 0; i <= n; i++) { P.push(K.at(c01(t), a)); t += dt * (0.7 + 0.6 * rn(seed, i)); a += da * (0.6 + 0.8 * rn(seed + 7, i)) + (rn(seed + 3, i) - 0.5) * 0.34; }
      // (over an edge of cloth it stops, and goes on beyond)
      let o = 0; for (let i = 1; i <= P.length; i++) if (i === P.length || hyp(P[i][0][0] - P[i - 1][0][0], P[i][0][1] - P[i - 1][0][1], P[i][0][2] - P[i - 1][0][2]) > 0.17 * g) { if (i - o > 2) F.crack(P.slice(o, i), w * g, hot, warm, (g - 1) * 0.003); o = i; }
      return P;
    };
    // a clump of splinters about a place
    const clump = (t, a, n, L, r, col, seed, spread) => { const [p, nn] = K.at(t, a), W = F.weigh(p[0], p[1], p[2]); for (let i = 0; i < n; i++) { const f = i * 2.4 + seed, s = i ? (spread || 0.55) * (0.6 + 0.6 * rn(seed, i)) : 0.12, u = unit(Math.abs(nn[1]) < 0.9 ? cross([0, 1, 0], nn) : cross([1, 0, 0], nn)), v = cross(nn, u), d = unit(mad(mad(mad(nn, u, Math.cos(f) * s), v, Math.sin(f) * s), B0, 0.4)), l = L * g * (i ? 0.38 + 0.34 * rn(seed + 1, i) : 1), rr = r * g * (i ? 0.7 : 1); F.spike(mad(mad(p, u, Math.cos(f) * rr * 1.1 * (i ? 1 : 0)), v, Math.sin(f) * rr * 1.1 * (i ? 1 : 0)), d, l, rr, { n: 6, s: 3, sharp: 0.72, turn: i, sink: 1.4, w: W, col: (q, k) => mix(col[0], col[1], c01(q * 1.1) * (0.75 + 0.25 * Math.sin(k * 19 + i))) }); } };
    if (kind === 'horns') {
      // (old: great rough horns swept back, one broken off short; moss in its coat along the back)
      K.horns.forEach(([p, d, bone], i) => { const s = p[0] < 0 ? -1 : 1, br = i === 1; F.spike(p, d, (br ? 0.2 : 0.4) * g * (K.hornL || 1), 0.03 * g * (K.hornR || 1), { n: 7, s: br ? 6 : 11, ring: 0.1, pow: br ? 0.3 : 0.75, cut: br ? 0.72 : 0, curl: [-s * 0.035, -0.105, -0.05], bone, z: 0.8, sink: 1.1, col: (t, k) => { const c = mix([0.2, 0.165, 0.135], [0.6, 0.54, 0.44], Math.pow(t, 1.5)); return br && t > 0.99 ? [0.7, 0.62, 0.48] : [c[0] * (0.85 + 0.3 * rn(Math.round(t * 11), Math.round(k * 7))), c[1], c[2]]; } }); });
      for (let i = 0; i < 20; i++) { const [p, n] = K.at(0.1 + 0.8 * (Math.floor(i / 5) + 0.5 * rn(i, 6)) / 3.5, (rn(i, 1) - 0.5) * 1.1 + (Math.floor(i / 5) % 2 ? 0.5 : -0.5)), r = (0.018 + 0.03 * rn(i, 2)) * g; F.lump(p, n, r, r * 0.26, 6, (t) => mix([0.12, 0.13, 0.075], [0.25, 0.27, 0.13], c01(t) * (0.5 + 0.5 * rn(i, 3))), 0.9); }
    } else if (kind === 'ember') {
      // (the hide split along the back and down the flanks, burning under it)
      const H = [1, 0.86, 0.6], M = [0.62, 0.3, 0.2]; for (const s of [-1, 1]) { vein(0.04, s * 0.55, 0.075, 0, 11, 0.017, H, M, 20 + s); for (let i = 0; i < (UP ? 3 : 5); i++) vein(0.1 + i * 0.18, s * 0.6, 0.022 * (i % 2 ? 1 : -1), s * 0.17, 5, 0.012, H, M, 31 + i * 5 + s); if (UP) { vein(0.24, s * 2.8, 0.07, -s * 0.05, 8, 0.015, H, M, 61 + s); for (let i = 0; i < 2; i++) vein(0.3 + i * 0.3, s * 2.7, 0.02 * (i ? 1 : -1), -s * 0.2, 5, 0.011, H, M, 66 + i * 5 + s); } }
    } else if (kind === 'ice') {
      const C = [[0.36, 0.5, 0.6], [0.82, 0.92, 0.98]]; for (let i = 0; i < 7; i++) clump(0.05 + 0.86 * i / 6, (i % 2 ? 1 : -1) * (0.15 + 0.5 * rn(i, 1)), i % 3 || UP ? 3 : 4, 0.17 + 0.11 * rn(i, 2), 0.019, C, i * 3 + 1); for (const s of [-1, 1]) clump(0.22, s * 1.25, 3, 0.13, 0.016, C, 40 + s); if (UP) for (const s of [-1, 1]) clump(0.2, s * 2.15, 3, 0.12, 0.016, C, 50 + s);
    } else if (kind === 'spikes') {
      // (boils, ripe, and short thorns between them)
      for (let i = 0; i < 24; i++) { const c = Math.floor(i / 6), big = i % 6 === 0, [p, n] = K.at(0.14 + 0.24 * c + (rn(i, 1) - 0.5) * 0.15, ((c % 2 ? 1 : -1) * (UP && i % 6 < 3 ? 2.35 : 0.8)) + (rn(i, 2) - 0.5) * 0.7), r = (big ? 0.034 : 0.011 + 0.012 * rn(i, 3)) * g; F.lump(p, n, r, r * (big ? 0.75 : 0.9), big ? 8 : 6, (t) => (t > 0.95 ? [0.62, 0.58, 0.3] : mix([0.2, 0.13, 0.09], [0.42, 0.36, 0.16], c01(t * 1.2)))); }
      for (let i = 0; i < 13; i++) { const [p, n] = K.at(0.03 + 0.92 * i / 12, (i % 2 ? 1 : -1) * 0.22 * rn(i, 4)); F.spike(p, mad(n, B0, 0.55), (0.09 + 0.07 * rn(i, 5)) * g, 0.0145 * g, { n: 5, s: 3, curl: [B0[0] * 0.12, B0[1] * 0.12, B0[2] * 0.12], col: (t) => mix([0.2, 0.22, 0.1], [0.55, 0.52, 0.34], t) }); }
    } else if (kind === 'sparks') {
      // (where lightning has run over it: burnt branches, still alight at the heart)
      const H = [1, 0.95, 0.82], M = [0.44, 0.36, 0.26]; for (const s of [-1, 1]) { const P = vein(0.03, s * 0.35, 0.062, s * 0.03, 13, 0.0085, H, M, 60 + s); if (UP) { vein(0.2, s * 2.75, 0.06, -s * 0.04, 9, 0.0085, H, M, 160 + s); for (let i = 0; i < 4; i++) vein(0.26 + i * 0.15, s * (2.65 - 0.03 * i), 0.034, -s * 0.2, 4, 0.0062, H, M, 170 + i * 3 + s); } for (let i = 0; i < (UP ? 3 : 6); i++) { const t = 0.07 + i * (UP ? 0.27 : 0.135); vein(t, s * (0.4 + 0.03 * i), 0.034, s * 0.2, 5, 0.0062, H, M, 70 + i * 3 + s); vein(t + 0.06, s * (0.95 + 0.05 * i), -0.02, s * 0.15, 3, 0.0045, H, M, 90 + i * 3 + s); } }
    } else if (kind === 'wisps') {
      // (its outline comes undone: long thin rags of the dark, trailing)
      F.al = []; for (let i = 0; i < 60; i++) { const [p, n] = K.at(rn(i, 1), (rn(i, 2) - 0.5) * 4.2), d = lay(n, B0, 0.25 + 0.6 * rn(i, 3)); F.lock(p, n, d, (0.12 + 0.24 * rn(i, 4)) * Math.max(g, 0.95), (0.014 + 0.02 * rn(i, 5)) * Math.max(g, 0.95), -0.16 + 0.2 * rn(i, 6), [0.05, 0.045, 0.055], [0.2, 0.18, 0.24], { twist: (rn(i, 7) - 0.5) * 1.6 }); }
    } else if (kind === 'bones') {
      // (its own bones come out through it: a row of plates down the back, ribs, a mask over the brow)
      const col = (q) => (t) => { const c = mix([0.42, 0.34, 0.25], [0.8, 0.75, 0.62], c01(t * 1.3)); return [c[0] * q, c[1] * q, c[2] * q]; };
      for (let i = 0, m = UP ? 7 : 8; i <= m; i++) { const [p, n] = K.at(0.02 + 0.94 * i / m, 0); F.spike(p, mad(n, B0, 0.5), (0.1 + 0.05 * Math.sin(i * 0.4 + 0.6)) * g, 0.034 * g, { n: 6, s: UP ? 2 : 3, z: 0.4, turn: 0.52, pow: 0.55, curl: [B0[0] * 0.14, B0[1] * 0.14, B0[2] * 0.14], cut: i % 3 === 1 ? 0.3 : 0, col: col(0.85 + 0.3 * rn(i, 1)) }); }
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const P = []; for (let j = 0; j < 6; j++) P.push(K.at(0.16 + i * 0.1 + j * 0.012, s * (0.75 + j * 0.24))); for (let j = 0; j < 5; j++) { const [a, n] = P[j], b = P[j + 1][0]; F.spike(mad(a, n, 0.002 * g), [b[0] - a[0], b[1] - a[1], b[2] - a[2]], hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 1.25, (0.0125 - 0.0013 * j) * g, { n: 5, s: 1, cut: 0.72, sink: 0.4, col: col(0.8 + 0.3 * rn(i, j)) }); } }
      if (K.mask) K.mask(F, col(1));
    } else if (kind === 'crystal') {
      const C = [[0.14, 0.2, 0.34], [0.55, 0.78, 1]]; for (let i = 0; i < 8; i++) clump(0.03 + 0.92 * i / 7, (i % 2 ? 1 : -1) * (0.1 + 0.75 * rn(i, 1)), i % 2 ? 3 : 4, 0.2 + 0.15 * rn(i, 2), 0.026 + 0.008 * rn(i, 3), C, i * 5 + 2, 0.7); if (UP) for (const s of [-1, 1]) clump(0.16, s * 2.05, 3, 0.17, 0.024, C, 60 + s, 0.7);
    } else if (kind === 'abyss') {
      // (black thorns, long and bent, and under them veins of a dull red)
      const T = (t) => mix([0.1, 0.05, 0.06], [0.03, 0.02, 0.025], t); for (let i = 0; i < 20; i++) { const [p, n] = K.at(0.02 + 0.94 * i / 19, (i % 3 - 1) * (0.3 + 0.5 * rn(i, 1))); F.spike(p, mad(n, B0, 0.35), (0.14 + 0.17 * rn(i, 2)) * g, 0.0165 * g, { n: 4, s: 4, pow: 0.9, curl: [B0[0] * 0.18, B0[1] * 0.18, B0[2] * 0.18], col: T }); }
      K.horns.forEach(([p, d, bone]) => { const s = p[0] < 0 ? -1 : 1; F.spike(p, d, 0.3 * g * (K.hornL || 1), 0.021 * g, { n: 5, s: 6, curl: [-s * 0.05, 0.02, 0.02], bone, col: T }); });
      const H = [0.9, 0.5, 0.42], M = [0.34, 0.12, 0.1]; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const f = UP && i > 1; vein(f ? 0.24 + (i - 2) * 0.2 : 0.06 + i * 0.19, s * (f ? 2.8 : 0.5), 0.02 * (i % 2 ? 1 : -1), s * (f ? -0.2 : 0.2), 6, 0.0085, H, M, 131 + i * 5 + s); }
    }
    return F.done();
  };

  // ================================================================ ハウンド
  // A beast of the pack, too heavy before and starved behind: a great hump of shoulders with a mane of coarse hair standing on it, a deep
  // keel of ribs that show, a belly drawn up to nothing, hip bones under the skin; a long low head, the lips gone back from the teeth to
  // the corner of the jaw, one ear torn; mange, old bites, three claw marks over the shoulder; mud to the elbows.
  // The places of its bones, in the frame it stands in (x to its left, y up, z ahead):
  const HL = { fa: 0.265, fb: 0.418, ra: 0.3, rb: 0.385, rc: 0.205, FH: [0.13, 0.725, 0.385], RH: [0.1, 0.805, -0.36], FF: [0.152, 0.075, 0.372], RF: [0.15, 0.08, -0.44] };
  const hLeg = (() => { // (as it stands: elbow, stifle, hock)
    const p = (a) => V(a[0], a[1], a[2]), K = V(), H = p(HL.RH), F = p(HL.RF), el = bend(p(HL.FH), p(HL.FF), HL.fa, HL.fb, V(0, 0, -1), V());
    bend(H, F, HL.ra + HL.rc, HL.rb, V(0, 0, 1), K); const u = K.clone().sub(H).normalize(), st = H.clone().addScaledVector(u, HL.ra), hk = F.clone().addScaledVector(u, -HL.rc);
    return { el: el.toArray(), st: st.toArray(), hk: hk.toArray() };
  })();
  // the bones: name, place, the line its flesh lies along (a, b), how thick that is, the ones beside it
  const HB = kit((b) => {
    const fl = side;
    b('body', [0, 0.78, 0], [0, 0.8, 0.36], [0, 0.8, 0.02], 0.2, ['rear', 'neck', 'fu0', 'fu1'], 0.3);
    b('rear', [0, 0.82, -0.07], [0, 0.84, -0.17], [0, 0.84, -0.44], 0.14, ['body', 'ru0', 'ru1', 't0'], 0.35);
    b('neck', [0, 0.9, 0.48], [0, 0.92, 0.5], [0, 0.95, 0.6], 0.13, ['body', 'head'], 0.3);
    b('head', [0, 0.96, 0.6], [0, 0.97, 0.68], [0, 0.95, 0.95], 0.09, ['neck'], 0.3);
    b('jaw', [0, 0.925, 0.63], null, null, 0, []);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, H = fl(HL.FH, s), E1 = fl(hLeg.el, s), F = fl(HL.FF, s), RH = fl(HL.RH, s), S1 = fl(hLeg.st, s), K = fl(hLeg.hk, s), R = fl(HL.RF, s);
      b('fu' + i, H, H, E1, 0.075, ['body', 'fl' + i], 0.4); b('fl' + i, E1, E1, F, 0.05, ['fu' + i, 'fp' + i], 0.35); b('fp' + i, F, F, [F[0], 0.03, F[2] + 0.06], 0.045, ['fl' + i], 0.3);
      b('ru' + i, RH, RH, S1, 0.09, ['rear', 'rl' + i], 0.4); b('rl' + i, S1, S1, K, 0.05, ['ru' + i, 'rm' + i], 0.35); b('rm' + i, K, K, R, 0.035, ['rl' + i, 'rp' + i], 0.35); b('rp' + i, R, R, [R[0], 0.03, R[2] + 0.06], 0.045, ['rm' + i], 0.3);
    }
    b('t0', [0, 0.86, -0.49], [0, 0.85, -0.52], [0, 0.72, -0.64], 0.035, ['rear', 't1'], 0.4); b('t1', [0, 0.72, -0.64], [0, 0.72, -0.64], [0, 0.55, -0.7], 0.025, ['t0', 't2'], 0.4); b('t2', [0, 0.55, -0.7], [0, 0.55, -0.7], [0, 0.38, -0.7], 0.02, ['t1'], 0.4);
    b('e0', [-0.058, 1.012, 0.575], null, null, 0, []); b('e1', [0.058, 1.012, 0.575], null, null, 0, []);
  });
  // the trunk by its cross-sections from the root of the tail to the neck: z, the middle's height, half its breadth, half its depth
  const HT = [[-0.62, 0.86, 0.025, 0.03], [-0.54, 0.855, 0.07, 0.075], [-0.45, 0.845, 0.108, 0.125], [-0.34, 0.845, 0.115, 0.135], [-0.22, 0.86, 0.09, 0.105], [-0.1, 0.85, 0.105, 0.135], [0.04, 0.805, 0.14, 0.2], [0.18, 0.775, 0.16, 0.255], [0.3, 0.785, 0.16, 0.27], [0.42, 0.825, 0.145, 0.24], [0.52, 0.875, 0.118, 0.175], [0.62, 0.925, 0.092, 0.125], [0.72, 0.945, 0.07, 0.09]];
  const HTL = (() => { // (a table of it, eased between the sections)
    const n = 135, z0 = HT[0][0], z1 = HT[HT.length - 1][0], T = new Float32Array(n * 3), pt = (i) => HT[Math.max(0, Math.min(HT.length - 1, i))];
    for (let i = 0; i < n; i++) {
      const z = z0 + (z1 - z0) * i / (n - 1); let k = 0; while (k < HT.length - 2 && z > HT[k + 1][0]) k++; const a = pt(k - 1), b = pt(k), c = pt(k + 1), d = pt(k + 2), t = (z - b[0]) / (c[0] - b[0]);
      for (let j = 0; j < 3; j++) { const p = b[j + 1], q = c[j + 1], m0 = (q - a[j + 1]) / (c[0] - a[0] || 1) * (c[0] - b[0]), m1 = (d[j + 1] - p) / (d[0] - b[0] || 1) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t; T[i * 3 + j] = (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * q + (t3 - t2) * m1; }
    }
    return { T, n, z0, s: (n - 1) / (z1 - z0) };
  })();
  const houndGeo = () => {
    const S = SS(), smin = S.smin, { T, n: TN, z0: TZ, s: TS } = HTL, F = HL, el = hLeg.el, st = hLeg.st, hk = hLeg.hk;
    // the ribs: how deep the groove between two is, there (they slope back as they go down)
    const ribs = (ax, y, z) => { if (z < -0.1 || z > 0.27 || y < 0.6 || y > 0.99 || ax < 0.05) return 0; const m = c01((z + 0.1) / 0.06) * c01((0.27 - z) / 0.05) * c01((y - 0.6) / 0.06) * c01((0.99 - y) / 0.07); return m * (0.5 - 0.5 * Math.cos((z + (y - 0.8) * 0.42) * 6.2832 / 0.062)); };
    const trunk = (x, y, z) => {
      const ax = Math.abs(x), u = (z - TZ) * TS, i = u < 0 ? 0 : u > TN - 1.001 ? TN - 2 : Math.floor(u), t = u < 0 ? 0 : u > TN - 1 ? 1 : u - i, a = i * 3;
      const cy = T[a] + (T[a + 3] - T[a]) * t, rx0 = T[a + 1] + (T[a + 4] - T[a + 1]) * t, ry = T[a + 2] + (T[a + 5] - T[a + 2]) * t, v = (y - cy) / ry, vv = v < -1 ? -1 : v > 1 ? 1 : v;
      // (narrower toward the spine and toward the breastbone)
      const rx = rx0 * (1 - 0.13 * vv - 0.16 * vv * vv), p = ax / rx, k0 = Math.sqrt(p * p + v * v), k1 = Math.sqrt(p * p / (rx * rx) + v * v / (ry * ry)); let d = k1 < 1e-6 ? -rx : k0 * (k0 - 1) / k1;
      if (u < 0) d = Math.max(d, 0) + (TZ - z); else if (u > TN - 1) d = Math.max(d, 0) + (z - TZ - (TN - 1) / TS);
      if (d > 0.2) return d - 0.08;
      if (z > -0.02) {
        // the hump over the shoulders, the blades under the skin, the breast
        d = smin(d, S.ell(ax, y, z, 0, 1.0, 0.3, 0.075, 0.115, 0.17), 0.08);
        d = smin(d, S.ell(ax, y - (z - 0.33) * 0.55, z, 0.105, 0.88, 0.33, 0.042, 0.165, 0.075), 0.035);
        d = smin(d, S.cap(ax, y, z, 0.082, 1.01, 0.235, 0.135, 0.75, 0.405, 0.012), 0.035);
        d = smin(d, S.ell(ax, y, z, 0.055, 0.68, 0.47, 0.06, 0.09, 0.06), 0.05);
        // the skin of the throat hanging
        d = smin(d, S.cap(0, y, z, 0, 0.735, 0.5, 0, 0.87, 0.66, 0.016) + ax * 0.55, 0.04);
      } else {
        // the hip bones, the hollow of the flank before them
        d = smin(d, S.ell(ax, y, z, 0.066, 0.925, -0.28, 0.026, 0.04, 0.055), 0.045);
        d = smin(d, S.ell(ax, y, z, 0.06, 0.9, -0.49, 0.026, 0.03, 0.045), 0.03);
        d = S.smax(d, -S.ell(ax, y, z, 0.15, 0.86, -0.19, 0.055, 0.07, 0.07), 0.05);
      }
      // the spine, bone by bone
      if (y > 0.92 && ax < 0.06) { const q = (z + 0.5) / 0.052, f = q - Math.floor(q) - 0.5; if (z > -0.52 && z < 0.2) d = smin(d, hyp(ax, y - (cy + ry * 1.0), f * 0.052) - 0.0135, 0.022); }
      d += 0.013 * ribs(ax, y, z);
      return d;
    };
    const legs = (x, y, z) => {
      const ax = Math.abs(x); let d = 1e9;
      if (z > -0.08) {
        // the fore leg: the arm's muscle, the point of the elbow, a sinewy fore-arm, the wrist, the pastern
        if (z < 0.6 && y < 0.95) {
          d = S.cone(ax, y, z, F.FH[0], F.FH[1], F.FH[2], el[0], el[1], el[2], 0.066, 0.042);
          d = smin(d, S.ell(ax, y, z, 0.142, 0.62, 0.268, 0.042, 0.115, 0.07), 0.04);
          d = smin(d, S.ell(ax, y, z, 0.15, 0.7, 0.425, 0.045, 0.075, 0.05), 0.04);
          d = smin(d, S.sph(ax, y, z, el[0] + 0.002, el[1] + 0.012, el[2] - 0.028, 0.021), 0.022);
          d = smin(d, S.cone(ax, y, z, el[0], el[1], el[2], 0.15, 0.2, 0.348, 0.041, 0.0235), 0.03);
          d = smin(d, S.ell(ax, y, z, 0.152, 0.4, 0.318, 0.036, 0.095, 0.037), 0.025);
          d = smin(d, S.sph(ax, y, z, 0.15, 0.185, 0.35, 0.0295), 0.016); d = smin(d, S.sph(ax, y, z, 0.15, 0.19, 0.322, 0.015), 0.012);
          d = smin(d, S.cone(ax, y, z, 0.15, 0.18, 0.352, F.FF[0], F.FF[1], F.FF[2], 0.022, 0.024), 0.018);
          // (the sinew behind the fore-arm)
          d = smin(d, S.cap(ax, y, z, 0.147, 0.42, 0.262, 0.15, 0.2, 0.322, 0.009), 0.014);
        }
      } else if (z < 0) {
        d = S.cone(ax, y, z, F.RH[0], F.RH[1] - 0.01, F.RH[2], st[0], st[1], st[2], 0.095, 0.047);
        d = smin(d, S.ell(ax, y, z, 0.115, 0.7, -0.415, 0.052, 0.15, 0.085), 0.04);
        d = smin(d, S.ell(ax, y, z, 0.122, 0.665, -0.285, 0.05, 0.13, 0.055), 0.04);
        d = smin(d, S.sph(ax, y, z, st[0], st[1] + 0.005, st[2] + 0.012, 0.036), 0.022);
        d = smin(d, S.cone(ax, y, z, st[0], st[1], st[2], hk[0], hk[1], hk[2], 0.045, 0.021), 0.028);
        d = smin(d, S.ell(ax, y, z, 0.128, 0.455, -0.365, 0.032, 0.085, 0.045), 0.026);
        // (the tendon to the heel, the hollow before it)
        d = smin(d, S.cap(ax, y, z, 0.13, 0.42, -0.43, hk[0], hk[1] + 0.022, hk[2] - 0.022, 0.0095), 0.013);
        d = smin(d, S.sph(ax, y, z, hk[0], hk[1] + 0.012, hk[2] - 0.017, 0.0205), 0.014);
        d = smin(d, S.cone(ax, y, z, hk[0], hk[1], hk[2], F.RF[0], F.RF[1], F.RF[2], 0.0235, 0.021), 0.016);
      }
      return d;
    };
    // a paw at its joint (x, z): the pad, four toes, spread
    const paw = (ax, y, z, px, pz) => {
      const u = ax - px, w = z - pz; if (y > 0.16 || Math.abs(u) > 0.12 || Math.abs(w) > 0.18) return 1e9;
      let d = S.ell(u, y, w, 0, 0.042, 0.03, 0.043, 0.032, 0.052);
      for (let i = 0; i < 4; i++) { const t = (i - 1.5) / 1.5, a = t * 0.3, e = 0.088 - Math.abs(t) * 0.022; d = smin(d, S.chain(u, y, w, [[t * 0.026, 0.05, 0.035], [t * 0.04, 0.052, e - 0.012], [t * 0.046 + a * 0.02, 0.021, e + 0.022]], 0.017, 0.0145, 0.008), 0.011); }
      return d;
    };
    const tail = (x, y, z) => { if (z > -0.4 || y > 1) return 1e9; let d = S.cone(x, y, z, 0, 0.86, -0.49, 0, 0.72, -0.64, 0.043, 0.023); d = smin(d, S.cone(x, y, z, 0, 0.72, -0.64, 0, 0.55, -0.7, 0.023, 0.015), 0.02); return smin(d, S.cone(x, y, z, 0, 0.55, -0.7, 0.005, 0.38, -0.69, 0.015, 0.008), 0.015); };
    // ---- the head, about (0, 0.96, 0.60)
    const lipY = (z) => -0.046 + 0.034 * sm((0.155 - z) / 0.13); // (the edge of the upper lip: up toward the corner of the jaw)
    const skull = (x, y0, z0) => {
      const y = y0 - 0.96, z = z0 - 0.6, ax = Math.abs(x);
      let d = S.ell(ax, y, z, 0, 0.02, -0.02, 0.07, 0.06, 0.105);
      d = smin(d, S.cap(0, y, z, 0, 0.076, -0.1, 0, 0.07, 0.01, 0.012) + ax * 0.35, 0.028);
      // brows over sunken eyes, the arch of the cheek, the muscle of the jaw
      d = smin(d, S.cap(ax, y, z, 0.02, 0.052, 0.1, 0.074, 0.055, 0.055, 0.0145), 0.016);
      const ch = S.chain(ax, y, z, [[0.045, 0.004, 0.105], [0.083, -0.002, 0.035], [0.074, 0.006, -0.055]], 0.0165, 0.015, 0.012);
      d = smin(d, ch, 0.022);
      d = smin(d, S.ell(ax, y, z, 0.063, -0.036, -0.012, 0.03, 0.05, 0.05), 0.026);
      // the muzzle: long, flat on top, pinched behind the nose
      const mz = S.cone(ax * 1.12, y, z, 0, 0.012, 0.075, 0, -0.012, 0.305, 0.051, 0.0335); d = smin(d, S.smax(mz, y - 0.047 + z * 0.075, 0.016), 0.022);
      d = smin(d, S.ell(ax, y, z, 0.024, -0.03, 0.215, 0.0175, 0.022, 0.095), 0.016);
      d = smin(d, S.sph(ax, y, z, 0.0, 0.006, 0.322, 0.026), 0.016);
      // (the hollow under the cheek, the eyes' sockets, the snout wrinkled up over the teeth)
      d = S.smax(d, -S.ell(ax, y, z, 0.074, -0.016, 0.105, 0.026, 0.016, 0.055), 0.022);
      d = S.smax(d, -S.ell(ax, y, z, 0.0655, 0.034, 0.093, 0.017, 0.0125, 0.02), 0.008);
      if (z > 0.08 && z < 0.27 && y > -0.035) { const m = sm((z - 0.08) / 0.05) * sm((0.27 - z) / 0.05) * c01((ax - 0.006) / 0.014) * c01((0.03 - Math.abs(y - 0.008)) / 0.014); d += 0.0042 * m * Math.sin((z - Math.abs(y) * 0.5 + ax * 0.55) * 6.2832 / 0.0275); }
      return S.smax(d, -(y - lipY(z)), 0.008);
    };
    const all = (x, y, z) => {
      let d = trunk(x, y, z); if (y < 0.98) d = smin(d, legs(x, y, z), z > 0 ? 0.045 : 0.05); if (z < -0.4) d = smin(d, tail(x, y, z), 0.03);
      if (y < 0.17) { d = smin(d, paw(Math.abs(x), y, z, F.FF[0], F.FF[2]), 0.018); d = smin(d, paw(Math.abs(x), y, z, F.RF[0], F.RF[2]), 0.018); }
      if (z > 0.46 && y > 0.75) d = smin(d, skull(x, y, z), 0.055);
      // (nothing of it quite even)
      return d < 0.06 ? d + (vn(x * 11 + 3, y * 11, z * 11) - 0.5) * 0.007 : d;
    };
    // ---- its coat: dark along the back, greyer below, patches gone bare and scabbed, the scars, the mud; the face dark
    const claw = (x, y, z) => { if (x < 0.06 || z < 0.1 || z > 0.42 || y < 0.68 || y > 0.98) return 0; let m = 0; for (let i = 0; i < 3; i++) { const a = [0.1, 0.955 - i * 0.045, 0.39 - i * 0.03], b = [0.1, 0.8 - i * 0.05, 0.2 - i * 0.018], q = seg(0.1, y, z, a, b), w = 0.0085 * (1 - Math.pow(Math.abs(SEG.t * 2 - 1), 3)); m = Math.max(m, c01(1.6 - q / Math.max(1e-4, w))); } return m; };
    const coat = (x, y, z, nx, ny, nz, o) => {
      const p = fbm(x * 5 + 11, y * 5, z * 5), q = vn(x * 30, y * 30 + 5, z * 30), back = sm((y - 0.86) / 0.14) * (z < 0.55 ? 1 : 0.7), low = sm((0.68 - y) / 0.2) * (y > 0.35 ? 1 : 0.4);
      let v = lerp(0.84, 0.56, back); v = lerp(v, 1, low * 0.55); v *= 0.76 + 0.48 * p; v *= 0.88 + 0.24 * q; o[0] = v * 1.02; o[1] = v * 0.98; o[2] = v * 0.93;
      // (mange: on the flanks, the haunches, the legs, never the mane)
      const b0 = fbm(x * 7.5 + 40, y * 7.5 + 3, z * 7.5 + 9) + (1 - back) * 0.05 - 0.6, bare = c01(b0 * 14) * (1 - back * 0.7);
      if (bare > 0) { mix3(o, 0.96, 0.66, 0.58, bare * 0.72); const scab = c01((vn(x * 42, y * 42, z * 42) - 0.6) * 5) * bare; mix3(o, 0.34, 0.17, 0.13, scab * 0.75); } else if (b0 > -0.03) { const k = 1 - Math.abs(b0 + 0.012) / 0.03; if (k > 0) { o[0] *= 1 - 0.3 * k; o[1] *= 1 - 0.32 * k; o[2] *= 1 - 0.32 * k; } }
      const cl = claw(x, y, z); if (cl > 0) mix3(o, 0.4, 0.1, 0.08, cl * 0.9);
      const rb = ribs(Math.abs(x), y, z); if (rb) { const k = 1 - rb * 0.34; o[0] *= k; o[1] *= k; o[2] *= k; }
      const mud = c01((0.36 - y) / 0.26) * (0.5 + 0.7 * q); if (mud > 0) mix3(o, 0.26, 0.2, 0.15, Math.min(0.9, mud));
      const a = ao(all, x, y, z, nx, ny, nz, 0.028); o[0] *= a; o[1] *= a; o[2] *= a;
    };
    const face = (x, y0, z0, nx, ny, nz, o) => {
      coat(x, y0, z0, nx, ny, nz, o); const y = y0 - 0.96, z = z0 - 0.6, ax = Math.abs(x), m = sm((z - 0.03) / 0.12);
      mix3(o, 0.5, 0.43, 0.39, m * 0.55);
      // (the bridge of the snout worn to the hide, dark about the eyes, the lips black and wet red at their edge)
      mix3(o, 0.72, 0.5, 0.44, sm((z - 0.12) / 0.06) * c01((y - 0.012) / 0.012) * c01((vn(x * 50, y0 * 50, z0 * 50) - 0.3) * 2) * 0.55);
      const e = hyp(ax - 0.064, y - 0.036, z - 0.092); mix3(o, 0.1, 0.07, 0.06, c01((0.034 - e) / 0.016) * 0.9);
      const lp = y - lipY(z); if (z > 0.01) mix3(o, 0.17, 0.08, 0.075, c01((0.02 - lp) / 0.012) * 0.92);
      if (ny < -0.6 && lp < 0.012 && z > 0.02) mix3(o, 0.2, 0.05, 0.05, 0.9);
      const w = c01(Math.sin((z - Math.abs(y) * 0.5 + ax * 0.55) * 6.2832 / 0.0275)) * sm((z - 0.08) / 0.05) * sm((0.27 - z) / 0.05); o[0] *= 1 - w * 0.3; o[1] *= 1 - w * 0.34; o[2] *= 1 - w * 0.34;
    };
    const Fl = new Flesh(HB), id = HB.id, limb = (x, y, z) => y < 0.545 || z < -0.52 || (z < -0.2 && y < 0.72) || (z > 0.17 && z < 0.5 && y < 0.73 + (z - 0.33) * 0.3 && Math.abs(x) > 0.105);
    // (the trunk coarser than the legs and the head: each cut goes a finger's breadth past where the next begins)
    const LY = 0.56, HZ = 0.615;
    const fur = { col: coat, uv: 4, up: limb }, AY = 0.13;
    Fl.add(carve(all, [-0.26, LY - 0.016, -0.72], [0.26, 1.18, HZ + 0.02], 0.0225, 0.91), fur);
    for (const s of [-1, 1]) for (const [x0, x1, z0, z1, pz] of [[0.03, 0.24, 0.12, 0.5, F.FF[2]], [0.02, 0.24, -0.72, -0.14, F.RF[2]]]) {
      Fl.add(carve(all, [s < 0 ? -x1 : x0, AY - 0.034, z0], [s < 0 ? -x0 : x1, LY + 0.01, z1], 0.0195, 0.915, 1.9), fur);
      Fl.add(carve(all, [s < 0 ? -x1 : x0 + 0.04, -0.02, pz - 0.08], [s < 0 ? -x0 - 0.04 : x1, AY, pz + 0.16], 0.0185, 0.91), fur);
    }
    // (the keel of the chest, between the fore legs)
    Fl.add(carve(all, [-0.034, 0.47, 0.0], [0.034, LY, 0.5], 0.0235, 0.955), fur);
    Fl.add(carve(all, [-0.13, 0.8, HZ], [0.13, 1.12, 0.98], 0.0116, 0.925), { col: face, uv: 5 });
    // the lower jaw: lean, the lip drawn down off the teeth
    const jawF = (x, y0, z0) => { const y = y0 - 0.96, z = z0 - 0.6, ax = Math.abs(x); let d = S.chain(ax, y, z, [[0.058, -0.03, 0.0], [0.05, -0.066, 0.06], [0.027, -0.076, 0.2], [0.006, -0.074, 0.272]], 0.019, 0.0155, 0.012); d = smin(d, S.ell(ax, y, z, 0, -0.082, 0.13, 0.034, 0.014, 0.12), 0.02); return S.smax(d, y + 0.061 - 0.03 * sm((0.09 - z) / 0.1), 0.006); };
    Fl.add(carve(jawF, [-0.1, 0.845, 0.56], [0.1, 0.955, 0.91], 0.0155, 0.9), { col: (x, y, z, nx, ny, nz, o) => { coat(x, y, z, nx, ny, nz, o); mix3(o, 0.34, 0.27, 0.24, 0.6); const a = ao(jawF, x, y, z, nx, ny, nz, 0.02); o[0] *= a; o[1] *= a; o[2] *= a; if (y > 0.96 - 0.071 + 0.03 * sm((0.69 - z) / 0.1)) mix3(o, 0.16, 0.06, 0.055, 0.85); }, uv: 5, bone: id.jaw });
    // the ears: hollow, laid back; the left one torn half away
    for (const s of [-1, 1]) {
      const m = new THREE.Matrix4().compose(V(s * 0.058, 1.012, 0.575), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75, s * 0.55, -s * 0.72, 'YXZ')), V(1, 1, 1));
      const g = ear(s < 0 ? 0.205 : 0.185, 0.047, 0.85, s > 0 ? (u, i) => (u < -0.1 ? 1 : 0.62 + 0.12 * Math.sin(i * 7)) * (Math.abs(u - 0.55) < 0.2 ? 0.72 : 1) : (u) => (Math.abs(u + 0.5) < 0.16 ? 0.84 : 1));
      Fl.add(plain(g), { at: m, bone: id['e' + (s > 0 ? 1 : 0)], uv: 5, col: (x, y, z, nx, ny, nz, o) => { const q = vn(x * 60, y * 60, z * 60), inn = nz > 0.2 && ny > -0.4; o[0] = 0.4 + 0.2 * q; o[1] = 0.36 + 0.18 * q; o[2] = 0.33 + 0.16 * q; if (inn) mix3(o, 0.42, 0.24, 0.21, 0.6); } });
    }
    // ---- hair in locks: the mane from the brow to the middle of the back, standing; the ruff down the sides of the neck; the breast, the
    // elbows, the backs of the thighs, the tail
    const rn = (i, k) => hsh(i, k, 77), dk = [0.34, 0.32, 0.3], md = [0.6, 0.56, 0.51], lt = [0.98, 0.93, 0.85];
    const lock = (from, way, grow, L, w, droop, c0, c1, tw, flat) => { const [p, n] = skinAt(all, from, way, 0.45); Fl.lock(p, n, grow(n), L, w, droop, c0, c1, { twist: tw, flat }); };
    let k = 0;
    for (let z = 0.63; z > -0.16; z -= 0.027) for (let j = -1; j <= 1; j++) {
      k++; const a = j * 0.34 + (rn(k, 1) - 0.5) * 0.35, zz = z + (rn(k, 2) - 0.5) * 0.03, big = sm((z + 0.16) / 0.3) * (1 - 0.45 * sm((z - 0.42) / 0.2)), L = (0.075 + 0.125 * big) * (0.75 + 0.5 * rn(k, 3)) * (j ? 0.85 : 1.1);
      lock([0, 0.86 + 0.06 * sm((zz - 0.45) / 0.2), zz], [Math.sin(a), Math.cos(a), 0], (n) => [n[0] * 0.6 + (rn(k, 4) - 0.5) * 0.35, n[1] * (0.62 + 0.3 * rn(k, 5)), n[2] * 0.4 - 0.72], L, 0.0125 + 0.007 * rn(k, 6), 0.1, dk, rn(k, 7) > 0.72 ? lt : md, (rn(k, 8) - 0.5) * 1.2);
    }
    for (let i = 0; i < 92; i++) {
      k++; const s = i % 2 ? 1 : -1, z = lerp(0.34, 0.665, rn(k, 1)), a = lerp(0.5, 2.45, Math.pow(rn(k, 2), 0.9)), L = 0.06 + 0.065 * rn(k, 3);
      lock([0, 0.86 + 0.08 * sm((z - 0.45) / 0.2), z], [s * Math.sin(a), Math.cos(a), 0], (n) => lay(n, [0, -0.45, -0.8], 0.3 + 0.3 * rn(k, 7)), L, 0.0095 + 0.006 * rn(k, 4), 0.12, rn(k, 8) > 0.5 ? dk : md, rn(k, 5) > 0.55 ? lt : md, (rn(k, 6) - 0.5) * 0.9, true);
    }
    for (let i = 0; i < 18; i++) { k++; const a = (rn(k, 1) - 0.5) * 1.5; lock([0, 0.76, 0.36], [Math.sin(a) * 0.5, -0.2 - rn(k, 2) * 0.62, 0.75], (n) => lay(n, [0, -1, 0], 0.55), 0.06 + 0.05 * rn(k, 3), 0.0095, 0.07, rn(k, 4) > 0.6 ? dk : md, rn(k, 4) > 0.3 ? lt : md, rn(k, 5) - 0.5, true); }
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { k++; const t = i / 6; lock([s * 0.14, 0.62 - t * 0.2, 0.28 + t * 0.015], [s * (0.1 + 0.3 * (rn(k, 3) - 0.5)), 0.05, -1], (n) => lay(n, [0, -1, -0.1], 0.5), 0.045 + 0.035 * rn(k, 1), 0.0095, 0.1, dk, rn(k, 4) > 0.5 ? lt : md, rn(k, 2) - 0.5, true); }
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { k++; const t = i / 10; lock([s * (0.1 + 0.02 * t), 0.81 - t * 0.27, -0.37 + 0.02 * t], [s * 0.7 * (rn(k, 3) - 0.35), 0.0, -1], (n) => lay(n, [0, -1, -0.15], 0.42), 0.055 + 0.045 * rn(k, 1), 0.0105, 0.1, dk, rn(k, 4) > 0.5 ? lt : md, rn(k, 2) - 0.5, true); }
    for (let i = 0; i < 40; i++) { k++; const t = Math.pow(i / 39, 0.85), P = [[0, 0.83, -0.525], [0, 0.72, -0.64], [0, 0.55, -0.7], [0.005, 0.38, -0.69]], q = t * 3, j = Math.min(2, Math.floor(q)), f = q - j, a = rn(k, 1) * 6.283, c = [lerp(P[j][0], P[j + 1][0], f), lerp(P[j][1], P[j + 1][1], f), lerp(P[j][2], P[j + 1][2], f)]; lock(c, [Math.cos(a), 0.0, Math.sin(a)], (n) => [n[0] * 0.3, -0.9, n[2] * 0.3 - 0.25], 0.07 + 0.075 * t * (0.6 + 0.6 * rn(k, 2)), 0.0105, 0.02, dk, rn(k, 3) > 0.75 ? lt : md, 0); }
    // (the cheeks, over where the head joins on)
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { k++; const t = i / 10; lock([s * 0.02, 0.945 - t * 0.02, 0.6 + 0.03 * rn(k, 3)], [s, 0.6 - t * 1.4, 0], (n) => lay(n, [0, -0.35, -1], 0.4), 0.06 + 0.035 * rn(k, 1), 0.0105, 0.1, rn(k, 4) > 0.5 ? dk : md, rn(k, 5) > 0.6 ? lt : md, rn(k, 2) - 0.5, true); }
    const out = { hide: (Fl.gain = 0.93, Fl).done() };

    // ---- what is wet or hard
    const W = new Flesh(HB), GUM = [0.23, 0.08, 0.075], tc = (x, y, z, nx, ny, nz, o) => { const q = vn(x * 120, y * 120, z * 120); o[0] = 0.86 - 0.12 * q; o[1] = 0.77 - 0.16 * q; o[2] = 0.56 - 0.2 * q; };
    // (a tooth: its root's place, its length, its breadth at the root, down (1) or up (-1), how far it hooks back, how far it leans out)
    const tooth = (x, y, z, l, r, dn, hook, lean, bone) => {
      const g = new THREE.ConeGeometry(r, l, 5, l > 0.03 ? 3 : 1, true), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const v = (P.getY(i) + l / 2) / l; P.setZ(i, P.getZ(i) * 1.25 - (hook || 0) * v * v); P.setX(i, P.getX(i) * 0.85 + (lean || 0) * v); }
      g.computeVertexNormals(); W.add(plain(g), { at: new THREE.Matrix4().compose(V(x, y - dn * (l / 2 - 0.006), z), new THREE.Quaternion().setFromEuler(new THREE.Euler(dn > 0 ? Math.PI : 0, 0, 0)), V(1, 1, dn > 0 ? -1 : 1)), bone, uv: 12, col: (a, b, c, nx, ny, nz, o) => { tc(a, b, c, nx, ny, nz, o); const v = b / l + 0.5; mix3(o, 0.42, 0.24, 0.14, c01((0.42 - v) / 0.4) * 0.75); } });
    };
    // the upper gums, bared; the canines, the fangs behind them, the shearing teeth back to the cheek, the small ones between
    const arc = (y0, w, z1, lift) => (t) => { const a = Math.abs(t), s = t < 0 ? -1 : 1; return a > 0.86 ? V(s * w * 0.5 * (1 - (a - 0.86) / 0.14), y0, z1) : V(s * lerp(w * 0.52, w * 1.75, Math.pow(1 - a / 0.86, 0.8)), y0 + lift * sm((0.45 - a) / 0.4), lerp(z1 - 0.004, z1 - 0.225, 1 - a / 0.86)); };
    const gum = (f, r, bone, dn) => { const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 10 - 1; pts.push(t < 0 ? f(-1 - t || -1e-6) : f(1 - t || 1e-6)); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, r, 4, false); W.add(plain(g), { bone, uv: 14, to: [0, 0.96, 0.6], col: (x, y, z, nx, ny, nz, o) => { const q = vn(x * 90, y * 90, z * 90); o[0] = GUM[0] * (0.75 + 0.5 * q); o[1] = GUM[1] * (0.7 + 0.5 * q); o[2] = GUM[2] * (0.7 + 0.5 * q); if (dn * ny > 0.3) mix3(o, 0.2, 0.05, 0.05, 0.6); } }); };
    const up = arc(-0.043, 0.026, 0.306, 0.03), dn = arc(-0.062, 0.022, 0.268, 0.028); gum(up, 0.0098, id.head, 1); gum(dn, 0.009, id.jaw, -1);
    const row = (f, L, bone, d) => { for (const s of [-1, 1]) for (const [t, l, r, hk2, ln] of L) { const p = f(s * t); tooth(p.x + s * 0.002, p.y + 0.96 - d * 0.004, p.z + 0.6, l, r, d, hk2, s * (ln || 0), bone); } };
    row(up, [[0.97, 0.017, 0.0042], [0.9, 0.021, 0.0048, 0.002], [0.8, 0.062, 0.0092, 0.014, 0.006], [0.7, 0.016, 0.005], [0.6, 0.022, 0.0062, 0.003], [0.49, 0.026, 0.0072, 0.004], [0.37, 0.032, 0.0088, 0.004], [0.25, 0.021, 0.0075], [0.14, 0.015, 0.006]], id.head, 1);
    row(dn, [[0.96, 0.013, 0.0036], [0.87, 0.047, 0.0082, 0.01, 0.007], [0.74, 0.013, 0.0045], [0.62, 0.018, 0.0056, 0.002], [0.5, 0.022, 0.0066, 0.002], [0.37, 0.027, 0.008, 0.003], [0.24, 0.017, 0.007]], id.jaw, -1);
    // the tongue, the roof of the mouth, the nose
    W.add(carve((x, y, z) => { let d = S.ell(x, y, z, 0, -0.064 + 0.5 * (z - 0.13) * (z - 0.13), 0.13, 0.024, 0.0085, 0.115); return d + Math.max(0, 0.004 - Math.abs(x)) * 0.8; }, [-0.05, -0.09, -0.01], [0.05, -0.03, 0.27], 0.0145), { to: [0, 0.96, 0.6], bone: id.jaw, uv: 10, col: (x, y, z, nx, ny, nz, o) => { const k2 = c01((z - 0.02) / 0.12); o[0] = 0.2 + 0.26 * k2; o[1] = 0.07 + 0.09 * k2; o[2] = 0.08 + 0.09 * k2; } });
    W.add(carve((x, y, z) => { const ax = Math.abs(x); let d = S.ell(ax, y, z, 0, 0.012, 0.334, 0.0245, 0.0205, 0.0195); d = smin(d, S.ell(ax, y, z, 0.013, 0.0, 0.33, 0.012, 0.0135, 0.016), 0.008); d = S.smax(d, -S.ell(ax, y, z, 0.0125, 0.007, 0.352, 0.0062, 0.0072, 0.014), 0.005); return S.smax(d, -(S.cap(0, y, z, 0, 0.0, 0.352, 0, -0.03, 0.345, 0.0016) + ax), 0.004); }, [-0.04, -0.025, 0.3], [0.04, 0.042, 0.365], 0.0086), { to: [0, 0.96, 0.6], bone: id.head, uv: 16, col: (x, y, z, nx, ny, nz, o) => { const q = 0.8 + 0.4 * vn(x * 200, y * 200, z * 200); o[0] = 0.13 * q; o[1] = 0.11 * q; o[2] = 0.11 * q; if (hyp(Math.abs(x) - 0.0125, y - 0.007, 0) < 0.0065) { o[0] = o[1] = o[2] = 0.02; } } });
    // claws: long, dark, worn pale at the point
    for (const [px, pz, a, b] of [[F.FF[0], F.FF[2], 'fp', 0.044], [F.RF[0], F.RF[2], 'rp', 0.038]]) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const t = (i - 1.5) / 1.5, e = 0.088 - Math.abs(t) * 0.022, g = new THREE.ConeGeometry(0.0098, b, 5, 2, true), P = g.attributes.position; for (let q = 0; q < P.count; q++) { const v = P.getY(q) / b + 0.5; P.setZ(q, P.getZ(q) * 1.3 - 0.012 * v * v); }
      g.computeVertexNormals(); W.add(plain(g), { at: new THREE.Matrix4().compose(V(s * (px + t * 0.049 + t * 0.006), 0.021, pz + e + 0.044), new THREE.Quaternion().setFromEuler(new THREE.Euler(1.72, s * t * 0.25, 0, 'YXZ')), V(1, 1, 1)), bone: id[a + (s > 0 ? 1 : 0)], uv: 12, col: (x, y, z, nx, ny, nz, o) => { const v = y / b + 0.5; o[0] = lerp(0.2, 0.52, v * v); o[1] = lerp(0.17, 0.46, v * v); o[2] = lerp(0.145, 0.38, v * v); } });
    }
    out.wet = W.done();
    // the eyes: small, deep, turned a little ahead
    const Y = new Flesh(HB), eg = new THREE.SphereGeometry(0.0135, 8, 6);
    for (const s of [-1, 1]) Y.add(plain(eg), { at: new THREE.Matrix4().makeTranslation(s * 0.0595, 0.96 + 0.034, 0.6 + 0.0895), bone: id.head, uv: 1, col: (x, y, z, nx, ny, nz, o) => { o[0] = o[1] = o[2] = 1; } });
    out.eye = Y.done();
    // where the marks of a variant grow (05_marks): along the back from the neck to the root of the tail
    const hc = (t) => [0, 0.87, lerp(0.45, -0.5, t)];
    out.K = {
      bones: HB, at: (t, a) => skinAt(all, hc(t), [Math.sin(a), Math.cos(a), 0], 0.45),
      horns: [-1, 1].map((s) => [[s * 0.036, 1.035, 0.605], [s * 0.42, 0.72, -0.42], id.head]), hornL: 0.95,
      // (its own skull through the skin of the brow and the bridge of the snout)
      mask: (M, col) => M.add(carve((x, y, z) => S.smax(S.smax(all(x, y, z) - 0.0055, 0.968 + 0.016 * sm((0.72 - z) / 0.08) + (vn(x * 70, 3, z * 70) - 0.5) * 0.014 - y, 0.004), -hyp(Math.abs(x) - 0.066, y - 0.994, (z - 0.692) * 0.8) + 0.021, 0.004), [-0.1, 0.945, HZ + 0.008], [0.1, 1.08, 0.9], 0.0145, 0.91), { bone: id.head, uv: 6, col: (x, y, z, nx, ny, nz, o) => { const c = col(0.4 + 0.5 * vn(x * 40, y * 40, z * 40)); const cr = Math.abs(vn(x * 34 + 9, y * 34, z * 20) - 0.5) < 0.018 ? 0.45 : 1; o[0] = c[0] * cr; o[1] = c[1] * cr; o[2] = c[2] * cr; } }),
    };
    return out;
  };
  // the hide's bones from the joints: called just before it is drawn
  const houndSolve = (J, inner) => {
    const id = HB.id, L = J.L, F = V(), H = V(), foot = V(), pole = V(), qb = new THREE.Quaternion(), qr = new THREE.Quaternion(), qk = new THREE.Quaternion(), e = new THREE.Euler();
    const D = [-1, 1].map((s) => { const m = (p) => side(p, s); return { f: [way(m(HL.FH), m(hLeg.el)), way(m(hLeg.el), m(HL.FF))], r: [way(m(HL.RH), m(hLeg.st)), way(m(hLeg.st), m(hLeg.hk)), way(m(hLeg.hk), m(HL.RF))] }; });
    return (R) => {
      const P = R.pos, Q = R.rot; where(J.body, inner, P[id.body], qb); Q[id.body].copy(qb);
      // the loins give with the stride: bent as the hind legs come forward under it, stretched as they go out behind
      const f = (L[0].hip.rotation.x + L[1].hip.rotation.x) / 2, h = (L[2].hip.rotation.x + L[3].hip.rotation.x) / 2, bnd = U.clamp((f - h) * 0.22, -0.3, 0.34);
      hangOn(R, id.rear, id.body, -bnd, 0, 0); qr.copy(Q[id.rear]);
      for (const [k, o] of [['neck', J.neck], ['head', J.head], ['jaw', J.jaw]]) where(o, inner, P[id[k]], Q[id[k]]);
      const jo = c01(J.jaw.rotation.x * 1.3), hx = J.head.rotation.x; for (const i of [0, 1]) hangOn(R, id['e' + i], id.head, -0.55 * jo + 0.15 * hx, 0, (i ? -1 : 1) * 0.25 * jo);
      for (let i = 0; i < 4; i++) {
        // (where the old leg has its sole, in the body's frame; and how flat its foot lies)
        const rear = i > 1, j = i % 2, s = j ? 1 : -1, d = D[j]; where(L[i].kn, inner, foot, qk); foot.add(_w.set(0, -0.36, 0).applyQuaternion(qk));
        const flat = flatness(Math.max(foot.y, 0), 0.16, qb); F.copy(foot); F.y = Math.max(foot.y, 0.004);
        if (!rear) {
          H.set(s * HL.FH[0], HL.FH[1] - 0.78, HL.FH[2]).applyQuaternion(qb).add(P[id.body]); F.y += 0.068; F.z += 0.022; F.x += s * 0.002;
          two(R, id['fu' + j], id['fl' + j], id['fp' + j], H, F, qb, d.f, HL.fa, HL.fb, pole.set(0, -0.1, -1).applyQuaternion(qb)); toes(R, id['fl' + j], id['fp' + j], flat, 0.75);
        } else {
          H.set(s * HL.RH[0], HL.RH[1] - 0.82, HL.RH[2] + 0.07).applyQuaternion(qr).add(P[id.rear]); F.y += 0.073; F.z -= 0.085 * (0.5 + 0.5 * flat);
          goat(R, id['ru' + j], id['rl' + j], id['rm' + j], id['rp' + j], H, F, qr, d.r, HL, pole.set(s * 0.12, 0, 1).applyQuaternion(qr), flat, 0.9);
        }
      }
      // the tail: the old joint's turn shared out along it, each length later and further
      const tx = J.tail.rotation.x + 0.2, ty = J.tail.rotation.y; hangOn(R, id.t0, id.rear, -tx * 0.8, 0, ty * 0.4); hangOn(R, id.t1, id.t0, -tx * 0.45, 0, ty * 0.55); hangOn(R, id.t2, id.t1, -tx * 0.45, 0, ty * 0.55);
    };
  };

  // ================================================================ インプ
  // A thing the size of a child, starved and quick: bent nearly double at the shoulders, every rib and knob of the spine to be counted, a
  // tight round belly; arms too long for it, burnt black from the elbow down by what it throws; the legs of a goat on a crow's feet; great
  // torn ears, a snout beaten flat, a mouth that goes back to the ears, full of needles; a hide of old dried red, darker over the back.
  const IL = { ra: 0.205, rb: 0.24, rc: 0.165, la: 0.185, lb: 0.195, H: [0.075, 0.545, -0.015], F: [0.112, 0.056, -0.02], S: [0.158, 0.918, -0.025], W: [0.2, 0.6, 0] };
  const iAt = (() => { const [st, hk] = goatAt(IL.H, IL.F, IL, [0.25, 0, 1]); return { st, hk, el: twoAt(IL.S, IL.W, IL.la, IL.lb, [0.45, 0, -1]) }; })();
  const IB = kit((b) => {
    b('hips', [0, 0.55, 0], [0, 0.57, -0.01], [0, 0.61, 0], 0.095, ['chest', 'ru0', 'ru1', 't0'], 0.35);
    b('chest', [0, 0.6, 0], [0, 0.72, -0.02], [0, 0.93, -0.05], 0.12, ['hips', 'neck', 'u0', 'u1'], 0.3);
    b('neck', [0, 0.975, -0.03], [0, 0.99, -0.02], [0, 1.03, 0], 0.055, ['chest', 'head'], 0.35);
    b('head', [0, 1.1, 0.02], [0, 1.11, 0.03], [0, 1.18, 0.02], 0.1, ['neck'], 0.25);
    b('jaw', [0, 1.075, 0.03], null, null, 0);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, p = (q) => side(q, s), W = p(IL.W), F = p(IL.F);
      b('u' + i, p(IL.S), p(IL.S), p(iAt.el), 0.036, ['chest', 'l' + i], 0.4); b('l' + i, p(iAt.el), p(iAt.el), W, 0.026, ['u' + i, 'h' + i], 0.35); b('h' + i, W, W, [W[0], 0.5, W[2] + 0.01], 0.035, ['l' + i], 0.3);
      b('ru' + i, p(IL.H), p(IL.H), p(iAt.st), 0.052, ['hips', 'rl' + i], 0.4); b('rl' + i, p(iAt.st), p(iAt.st), p(iAt.hk), 0.03, ['ru' + i, 'rm' + i], 0.35); b('rm' + i, p(iAt.hk), p(iAt.hk), F, 0.021, ['rl' + i, 'rp' + i], 0.35); b('rp' + i, F, F, [F[0], 0.02, F[2] + 0.06], 0.03, ['rm' + i], 0.3);
      b('e' + i, [s * 0.088, 1.13, -0.005], null, null, 0);
    }
    b('t0', [0, 0.55, -0.085], [0, 0.55, -0.1], [0, 0.45, -0.24], 0.026, ['hips', 't1'], 0.4); b('t1', [0, 0.45, -0.24], [0, 0.45, -0.24], [0, 0.4, -0.41], 0.019, ['t0', 't2'], 0.4); b('t2', [0, 0.4, -0.41], [0, 0.4, -0.41], [0, 0.47, -0.58], 0.015, ['t1'], 0.4);
  });
  const impGeo = () => {
    const S = SS(), smin = S.smin, smax = S.smax, L = IL, el = iAt.el, st = iAt.st, hk = iAt.hk, id = IB.id;
    // how deep between two ribs: they run round and down from the spine to the breast
    const ribs = (ax, y, z) => { if (y < 0.7 || y > 0.905 || ax < 0.022) return 0; const m = c01((y - 0.7) / 0.03) * c01((0.905 - y) / 0.04) * c01((ax - 0.022) / 0.02) * (z > 0.03 ? c01((0.115 - z) / 0.04) : 1); return m * (0.5 - 0.5 * Math.cos((y + z * 0.55) * 6.2832 / 0.05)); };
    const torso = (ax, y, z) => {
      let d = S.ell(ax, y, z, 0, 0.572, -0.012, 0.088, 0.062, 0.068);
      d = smin(d, S.ell(ax, y, z, 0, 0.65, 0.028, 0.079, 0.08, 0.072), 0.035);
      d = smin(d, S.ell(ax, y, z, 0, 0.795, -0.022, 0.108, 0.128, 0.09), 0.03);
      d = smin(d, S.ell(ax, y, z, 0, 0.91, -0.088, 0.112, 0.085, 0.085), 0.045);
      // the blades of the shoulders standing out, the collar bones, the crest of the hip
      d = smin(d, S.ell(ax, y - (0.88 - y) * 0, z, 0.082, 0.87, -0.118, 0.03, 0.062, 0.021), 0.022);
      d = smin(d, S.cone(ax, y, z, 0.01, 1.0, -0.04, 0.14, 0.93, -0.03, 0.036, 0.034), 0.03);
      d = smin(d, S.cap(ax, y, z, 0.016, 0.94, 0.042, 0.145, 0.945, 0.0, 0.0135), 0.026);
      d = smin(d, S.cap(ax, y, z, 0.03, 0.605, 0.055, 0.088, 0.615, -0.01, 0.011), 0.018);
      // the hollow under the ribs, at each side
      d = smax(d, -S.ell(ax, y, z, 0.125, 0.668, -0.01, 0.045, 0.042, 0.06), 0.035);

      // the neck: thrust forward, its cords
      d = smin(d, S.cone(ax, y, z, 0, 0.95, -0.035, 0, 1.075, 0.005, 0.05, 0.045), 0.03);
      d = smin(d, S.cap(ax, y, z, 0.014, 0.95, 0.03, 0.046, 1.07, 0.0, 0.0135), 0.02);
      return d + 0.0125 * ribs(ax, y, z);
    };
    const limbs = (ax, y, z) => {
      let d = S.sph(ax, y, z, L.S[0], L.S[1] - 0.004, L.S[2], 0.044);
      d = smin(d, S.cone(ax, y, z, L.S[0], L.S[1], L.S[2], el[0], el[1], el[2], 0.034, 0.021), 0.022);
      d = smin(d, S.ell(ax, y, z, lerp(L.S[0], el[0], 0.5), lerp(L.S[1], el[1], 0.5), lerp(L.S[2], el[2], 0.5) + 0.012, 0.027, 0.06, 0.027), 0.018);
      d = smin(d, S.sph(ax, y, z, el[0], el[1], el[2] - 0.006, 0.0225), 0.012);
      d = smin(d, S.cone(ax, y, z, el[0], el[1], el[2], L.W[0], L.W[1], L.W[2], 0.0205, 0.0165), 0.014);
      d = smin(d, S.ell(ax, y, z, lerp(el[0], L.W[0], 0.33), lerp(el[1], L.W[1], 0.33), lerp(el[2], L.W[2], 0.33), 0.026, 0.056, 0.026), 0.016);
      // the goat's legs
      let e = S.cone(ax, y, z, L.H[0], L.H[1], L.H[2], st[0], st[1], st[2], 0.062, 0.034);
      e = smin(e, S.ell(ax, y, z, 0.092, 0.47, -0.03, 0.046, 0.085, 0.052), 0.03);
      e = smin(e, S.sph(ax, y, z, st[0], st[1], st[2] + 0.008, 0.031), 0.016);
      e = smin(e, S.cone(ax, y, z, st[0], st[1], st[2], hk[0], hk[1], hk[2], 0.031, 0.0155), 0.018);
      e = smin(e, S.ell(ax, y, z, lerp(st[0], hk[0], 0.36), lerp(st[1], hk[1], 0.36) - 0.008, lerp(st[2], hk[2], 0.36) - 0.006, 0.0235, 0.05, 0.03), 0.018);
      e = smin(e, S.sph(ax, y, z, hk[0], hk[1] + 0.008, hk[2] - 0.012, 0.0175), 0.011);
      e = smin(e, S.cone(ax, y, z, hk[0], hk[1], hk[2], L.F[0], L.F[1], L.F[2], 0.0165, 0.017), 0.012);
      return Math.min(d, e);
    };
    // a foot like a crow's: three long toes before, one behind
    const foot = (ax, y, z) => {
      const u = ax - L.F[0], w = z - L.F[2]; if (y > 0.13 || Math.abs(u) > 0.13 || Math.abs(w) > 0.16) return 1e9; let d = S.ell(u, y, w, 0, 0.034, 0.008, 0.026, 0.024, 0.03);
      for (const [a, l] of [[-0.42, 0.088], [0.06, 0.104], [0.55, 0.086]]) { const s = Math.sin(a), c = Math.cos(a); d = smin(d, S.chain(u, y, w, [[s * 0.018, 0.036, c * 0.018], [s * l * 0.58, 0.034, c * l * 0.58], [s * l, 0.013, c * l]], 0.0145, 0.0125, 0.008), 0.008); }
      return smin(d, S.chain(u, y, w, [[0, 0.036, -0.012], [0.004, 0.024, -0.042], [0.006, 0.011, -0.058]], 0.0135, 0.0105, 0.008), 0.01);
    };
    // a hand hung open: a thumb and three fingers, all bone and knuckle, as long again as the palm
    const FG = [[[-0.004, -0.008, 0.012], [-0.022, -0.036, 0.036], [-0.026, -0.072, 0.044]], [[-0.018, -0.05, 0.012], [-0.022, -0.098, 0.022], [-0.018, -0.146, 0.008]], [[0.002, -0.056, 0.006], [0.006, -0.108, 0.016], [0.006, -0.16, -0.002]], [[0.02, -0.05, 0], [0.032, -0.094, 0.008], [0.032, -0.138, -0.01]]];
    const hand = (ax, y, z) => {
      const u = ax - L.W[0], v = y - L.W[1], w = z - L.W[2]; if (v > 0.05 || v < -0.2 || Math.abs(u) > 0.08) return 1e9; let d = S.ell(u, v, w, 0.001, -0.03, 0.003, 0.029, 0.038, 0.0165);
      for (const f of FG) d = smin(d, S.chain(u, v, w, f, 0.0115, 0.0105, 0.0065), 0.007); return d;
    };
    const tail = (x, y, z) => { if (z > -0.03 || y > 0.68) return 1e9; let d = S.cone(x, y, z, 0, 0.55, -0.085, 0, 0.45, -0.24, 0.032, 0.0185); d = smin(d, S.cone(x, y, z, 0, 0.45, -0.24, 0, 0.4, -0.41, 0.0185, 0.013), 0.014); return smin(d, S.cone(x, y, z, 0, 0.4, -0.41, 0, 0.47, -0.58, 0.013, 0.0075), 0.012); };
    // ---- the head, about (0, 1.1, 0.02)
    const lipY = (z) => -0.047 + 0.05 * sm((0.085 - z) / 0.1);
    const skull = (x, y0, z0) => {
      const y = y0 - 1.1, z = z0 - 0.02, ax = Math.abs(x);
      let d = S.ell(ax, y, z, 0, 0.047, -0.022, 0.087, 0.07, 0.108);
      d = smin(d, S.ell(ax, y, z, 0, -0.008, 0.055, 0.078, 0.05, 0.062), 0.03);
      // a heavy brow, drawn down between the eyes; cheek bones under the skin
      d = smin(d, S.cap(ax, y, z, 0.008, 0.042, 0.104, 0.078, 0.072, 0.055, 0.0175), 0.014);
      d = smin(d, S.chain(ax, y, z, [[0.055, -0.002, 0.082], [0.082, -0.002, 0.04], [0.085, 0.01, -0.02]], 0.0175, 0.0165, 0.012), 0.013);
      // the snout: short, broken, turned up, slit at the sides
      d = smin(d, S.cap(0, y, z, 0, 0.034, 0.103, 0, 0.012, 0.122, 0.0125) + ax * 0.55, 0.014);
      d = smin(d, S.ell(ax, y, z, 0.013, 0.0, 0.112, 0.0135, 0.015, 0.015), 0.01);
      d = smax(d, -S.ell(ax - (y + 0.004) * 0.35, y, z, 0.0095, -0.003, 0.13, 0.0052, 0.0125, 0.015), 0.004);
      // the sockets, slanted; the hollow of the cheek; the furrows from the snout out to the corner of the mouth, and over the brow
      d = smax(d, -S.ell(ax, y - (ax - 0.045) * 0.5, z, 0.0455, 0.022, 0.108, 0.0265, 0.0165, 0.034), 0.009);
      d = smax(d, -S.ell(ax, y, z, 0.09, -0.028, 0.055, 0.018, 0.013, 0.035), 0.016);
      // (the lip drawn back off the teeth, in pleats)
      if (y < 0.006 && z > 0.03) d += 0.0022 * c01((0.006 - y) / 0.02) * sm((z - 0.03) / 0.03) * Math.sin(Math.atan2(ax, z - 0.03) * 30);
      if (y > 0.05 && z > 0.02) d += 0.0034 * sm((z - 0.02) / 0.04) * Math.sin((y + ax * ax * 3) * 6.2832 / 0.0185) * c01((0.075 - ax) / 0.03);
      return smax(d, -(y - lipY(z)), 0.006);
    };
    const all = (x, y, z) => {
      const ax = Math.abs(x); let d = torso(ax, y, z); if (y < 1) d = smin(d, limbs(ax, y, z), 0.026); d = smin(d, tail(x, y, z), 0.02); if (y < 0.13) d = smin(d, foot(ax, y, z), 0.012); if (ax > 0.1 && y < 0.66) d = smin(d, hand(ax, y, z), 0.012); if (y > 0.95) d = smin(d, skull(x, y, z), 0.028);
      return d < 0.04 ? d + (vn(x * 17 + 3, y * 17, z * 17) - 0.5) * 0.006 : d;
    };
    // ---- its hide: dark over the back and the skull, sallow at the belly and inside the limbs, blotched, scabbed; burnt from the elbows down
    const burn = (ax, y) => (y < 0.8 ? sm((el[1] - 0.045 - y) / 0.09) * sm((ax - 0.147) / 0.012) : 0);
    const coat = (x, y, z, nx, ny, nz, o) => {
      const ax = Math.abs(x), p = fbm(x * 9 + 5, y * 9, z * 9), q = vn(x * 46, y * 46 + 3, z * 46), back = c01(0.5 - nz * 0.62 + ny * 0.3) * (y > 0.5 ? 1 : 0.55), v = lerp(1.04, 0.44, back) * (0.5 + 0.92 * p) * (0.86 + 0.28 * q) * (1 - 0.22 * c01((0.5 - y) / 0.1)); o[0] = v; o[1] = v * 0.96; o[2] = v * 0.92;
      // (the belly and the throat: yellower, thin, veined)
      const bl = c01((nz - 0.2) / 0.6) * c01((0.075 - ax) / 0.05) * c01((y - 0.56) / 0.05) * c01((1.04 - y) / 0.08); mix3(o, 1.02, 1.12, 1.0, bl * 0.4);
      const sc = c01((fbm(x * 15 + 30, y * 15, z * 15 + 8) - 0.6) * 11); mix3(o, 0.34, 0.2, 0.17, sc * 0.75); const sm0 = c01((fbm(x * 7 + 11, y * 5, z * 7 + 3) - 0.52) * 6); mix3(o, 0.3, 0.28, 0.27, sm0 * 0.6); const pale = c01((fbm(x * 11 + 70, y * 11, z * 11 + 18) - 0.63) * 10); mix3(o, 1.15, 1.25, 1.2, pale * 0.35);
      const rb = ribs(ax, y, z); if (rb) { const k = 1 - rb * 0.32; o[0] *= k; o[1] *= k; o[2] *= k; }
      // (knuckles, knees, elbows: worn to a callus)
      const kn = Math.max(c01(1.4 - hyp(ax - st[0], y - st[1], z - st[2] - 0.03) / 0.026), c01(1.4 - hyp(ax - el[0], y - el[1], z - el[2] + 0.024) / 0.02)); mix3(o, 0.8, 0.86, 0.78, kn * 0.55);
      const b = burn(ax, y); if (b > 0) { mix3(o, 0.16, 0.17, 0.18, b * 0.94); const cr = Math.abs(vn(x * 58 + 9, y * 40, z * 58) - 0.5); if (b > 0.6 && cr < 0.035) mix3(o, 1.15, 0.5, 0.22, (1 - cr / 0.035) * 0.6); }
      const ft = c01((0.13 - y) / 0.09) * (0.55 + 0.5 * q); mix3(o, 0.24, 0.22, 0.2, Math.min(0.88, ft));
      const a = ao(all, x, y, z, nx, ny, nz, 0.02); o[0] *= a; o[1] *= a; o[2] *= a;
    };
    const face = (x, y0, z0, nx, ny, nz, o) => {
      coat(x, y0, z0, nx, ny, nz, o); const y = y0 - 1.1, z = z0 - 0.02, ax = Math.abs(x);
      mix3(o, 0.09, 0.07, 0.07, c01((0.04 - hyp(ax - 0.0455, (y - (ax - 0.045) * 0.5 - 0.022) * 1.35, z - 0.095)) / 0.016) * 0.93);
      const fur = y > 0.05 && z > 0.02 ? c01(-Math.sin((y + ax * ax * 3) * 6.2832 / 0.0185)) * c01((0.075 - ax) / 0.03) * sm((z - 0.02) / 0.04) : 0; o[0] *= 1 - fur * 0.4; o[1] *= 1 - fur * 0.42; o[2] *= 1 - fur * 0.42;
      const lp = y - lipY(z); if (z > -0.04) mix3(o, 0.22, 0.12, 0.12, c01((0.013 - lp) / 0.009) * 0.9); if (ny < -0.6 && lp < 0.01 && z > -0.03) mix3(o, 0.2, 0.06, 0.06, 0.9);
      if (hyp((ax - 0.0095) * 1.6, y + 0.003, z - 0.125) < 0.0135) mix3(o, 0.08, 0.05, 0.05, 0.9);
    };
    const Fl = new Flesh(IB), hide = { col: coat, uv: 6.4 }, HY = 1.03;
    Fl.add(carve(all, [-0.215, 0.5, -0.2], [0.215, HY + 0.018, 0.16], 0.0172, 0.895), hide);
    for (const s of [-1, 1]) {
      const bx = (x0, y0, z0, x1, y1, z1, c, f, t) => Fl.add(carve(all, [s < 0 ? -x1 : x0, y0, z0], [s < 0 ? -x0 : x1, y1, z1], c, f, t), hide);
      bx(0.004, 0.09, -0.2, 0.2, 0.545, 0.16, 0.0148, 0.905, 1.8); bx(0.0, -0.02, -0.12, 0.25, 0.115, 0.14, 0.0136, 0.9); bx(0.142, 0.42, -0.08, 0.29, 0.63, 0.09, 0.0122, 0.9);
      // (the elbow stands out past the trunk's box)
      bx(0.2, 0.6, -0.2, 0.33, 0.9, 0.08, 0.0136, 0.92, 1.6);
    }
    Fl.add(carve(all, [-0.05, 0.3, -0.64], [0.05, 0.6, -0.17], 0.0142, 0.9), hide);
    Fl.add(carve(all, [-0.13, HY, -0.13], [0.13, 1.24, 0.22], 0.0114, 0.9), { col: face, uv: 7.5 });
    const jawF = (x, y0, z0) => { const y = y0 - 1.1, z = z0 - 0.02, ax = Math.abs(x); let d = S.chain(ax, y, z, [[0.078, -0.006, 0.0], [0.066, -0.05, 0.045], [0.026, -0.078, 0.1], [0.004, -0.08, 0.112]], 0.016, 0.0155, 0.0135); d = smin(d, S.ell(ax, y, z, 0, -0.096, 0.108, 0.016, 0.016, 0.014), 0.014); d = smin(d, S.ell(ax, y, z, 0, -0.074, 0.05, 0.04, 0.012, 0.055), 0.016); return smax(d, y + 0.064 - 0.055 * sm((0.07 - z) / 0.09), 0.005); };
    Fl.add(carve(jawF, [-0.11, 0.975, -0.01], [0.11, 1.12, 0.16], 0.0112, 0.93), { col: (x, y, z, nx, ny, nz, o) => { coat(x, y, z, nx, ny, nz, o); const a = ao(jawF, x, y, z, nx, ny, nz, 0.016); o[0] *= a; o[1] *= a; o[2] *= a; if (y - 1.1 > -0.074 + 0.055 * sm((0.09 - z) / 0.09)) mix3(o, 0.18, 0.07, 0.07, 0.85); }, uv: 6, bone: id.jaw });
    // the ears: a bat's, wide of the head, torn
    for (const s of [-1, 1]) {
      const m = new THREE.Matrix4().compose(V(s * 0.082, 1.125, 0.0), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, s * 0.75, -s * 1.02, 'YXZ')), V(1, 1, 1)), g = ear(0.205, 0.047, 0.95, s > 0 ? (u, i) => 1 - (Math.abs(u - 0.33) < 0.2 ? 0.42 : 0) : (u, i) => 1 - (Math.abs(u + 0.66) < 0.2 ? 0.3 : 0) - (Math.abs(u) < 0.1 ? 0.18 : 0));
      Fl.add(plain(g), { at: m, bone: id['e' + (s > 0 ? 1 : 0)], uv: 7, col: (x, y, z, nx, ny, nz, o) => { const q = fbm(x * 50, y * 26, z * 50), inn = nz > 0.1; o[0] = 0.5 + 0.3 * q; o[1] = 0.44 + 0.3 * q; o[2] = 0.42 + 0.3 * q; if (inn) { mix3(o, 0.95, 0.72, 0.66, 0.5); if (Math.abs(vn(x * 90, y * 30, 7) - 0.5) < 0.05) mix3(o, 0.4, 0.18, 0.17, 0.6); } const e = c01((y - 0.15) / 0.08); mix3(o, 0.25, 0.2, 0.19, e * 0.6); } });
    }
    // bristles down the spine and over the shoulders, on the elbows and hocks; the tuft at the barb of the tail
    const rn = (i, k) => hsh(i, k, 177), c0 = [0.2, 0.19, 0.18], c1 = [0.5, 0.46, 0.42]; let k = 0;
    const spine = (t) => [0, lerp(1.13, 0.6, t), lerp(-0.02, -0.03, t)];
    for (let i = 0; i < 46; i++) { k++; const t = i / 45, [p, n] = skinAt(all, spine(t), [(rn(k, 1) - 0.5) * 0.7, 0.25 * (1 - t), -1], 0.3); Fl.lock(p, n, lay(n, [0, -1, -0.1], 0.75 + 0.5 * rn(k, 2)), (0.03 + 0.05 * rn(k, 3)) * (1.2 - 0.6 * t), 0.0045 + 0.003 * rn(k, 4), 0.08, c0, c1, { twist: rn(k, 5) - 0.5, flat: true }); }
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { k++; const t = i / 8, [p, n] = skinAt(all, [s * lerp(st[0], hk[0], 0.25 + 0.7 * t), lerp(st[1], hk[1], 0.25 + 0.7 * t), lerp(st[2], hk[2], 0.25 + 0.7 * t)], [s * 0.3 * (rn(k, 1) - 0.5), 0.1, -1], 0.2); Fl.lock(p, n, lay(n, [0, -1, 0], 0.6), 0.03 + 0.02 * rn(k, 2), 0.005, 0.1, c0, c1, { flat: true }); }
    // a rag about the loins, tied with a cord
    const ring = (y, a0, a1, m, out) => { const A = []; for (let i = 0; i <= m; i++) { const a = lerp(a0, a1, i / m), [p, n] = skinAt(all, [0, y - 0.018 * Math.cos(a * 2), -0.01], [Math.sin(a), 0, Math.cos(a)], 0.3); A.push(mad(p, n, out)); } return A; };
    const cl = (x, y, z, nx, ny, nz, o) => { const q = fbm(x * 24, y * 24, z * 24), e = c01((0.6 - y) / 0.2); o[0] = (0.46 + 0.26 * q) * (1 - 0.35 * e); o[1] = (0.56 + 0.28 * q) * (1 - 0.35 * e); o[2] = (0.5 + 0.26 * q) * (1 - 0.35 * e); };
    for (const [a0, a1, l] of [[-0.62, 0.62, 0.17], [Math.PI - 0.7, Math.PI + 0.7, 0.13]]) { const A = ring(0.6, a0, a1, 7, 0.006); Fl.add(plain(rag(A, [0, -1, Math.cos(a0) > 0 ? 0.12 : -0.2], l, 3, a0 > 0 ? 5 : 9, (u, v) => [0, 0, 0.012 * v * Math.sin(u * 17 + a0)])), { uv: 7, col: cl, bone: id.hips }); }
    { const A = ring(0.6, 0, 6.2832, 16, 0.004).map((p) => V(p[0], p[1], p[2])); A.pop(); Fl.add(plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(A, true), 22, 0.0075, 4, true)), { uv: 9, bone: id.hips, col: (x, y, z, nx, ny, nz, o) => { const w = 0.5 + 0.5 * Math.sin((Math.atan2(x, z) * 22 + y * 300)); o[0] = 0.34 + 0.26 * w; o[1] = 0.42 + 0.3 * w; o[2] = 0.38 + 0.28 * w; } }); }
    const out = { hide: (Fl.gain = 0.88, Fl).done() };

    // ---- teeth like needles, in two rows that do not meet; gums; horns; claws; the barb
    const W = new Flesh(IB), BONE = (t) => mix([0.3, 0.2, 0.13], [0.86, 0.78, 0.6], c01(t * 2.4 + 0.1)), HORN = (t, q) => mix([0.1, 0.085, 0.08], [0.42, 0.36, 0.3], Math.pow(t, 1.4) * (0.8 + 0.4 * q));
    const arc = (y0, w, z1, back, lift) => (t) => { const a = Math.abs(t); return [t * w * (1 + 0.1 * a), y0 + lift * Math.pow(a, 2.2), z1 - back * Math.pow(a, 1.9)]; };
    const rows = (f, n, dn, bone, seed) => { for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * 2 - 1, q = f(t + (rn(i, seed) - 0.5) * 0.05), l = (0.017 + 0.021 * rn(i, seed + 1) + (Math.abs(Math.abs(t) - 0.38) < 0.08 ? 0.017 : 0)) * (1 - 0.4 * Math.abs(t)); W.spike([q[0], q[1] + 1.1, q[2] + 0.02], [(rn(i, seed + 2) - 0.5) * 0.35, -dn, 0.16 + 0.2 * (rn(i, seed + 3) - 0.5)], l, 0.0048, { n: 4, s: 2, pow: 0.85, curl: [0, 0, -0.18], bone, sink: 0.6, col: BONE }); } };
    const gum = (f, r, bone) => { const A = []; for (let i = 0; i <= 12; i++) { const q = f(i / 6 - 1); A.push(V(q[0], q[1] + 1.1, q[2] + 0.02)); } W.add(plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(A), 14, r, 4, false)), { bone, uv: 14, col: (x, y, z, nx, ny, nz, o) => { const q = vn(x * 160, y * 160, z * 160); o[0] = 0.17 + 0.14 * q; o[1] = 0.055 + 0.05 * q; o[2] = 0.055 + 0.045 * q; } }); };
    const up = arc(-0.044, 0.066, 0.112, 0.085, 0.036), dn = arc(-0.062, 0.06, 0.102, 0.08, 0.034); gum(up, 0.0068, id.head); gum(dn, 0.0066, id.jaw); rows(up, 15, 1, id.head, 11); rows(dn, 13, -1, id.jaw, 31);
    W.add(carve((x, y, z) => S.ell(x, y, z, 0, -0.062 + 2 * (z - 0.05) * (z - 0.05), 0.045, 0.026, 0.008, 0.052), [-0.04, -0.09, -0.02], [0.04, -0.035, 0.11], 0.011, 0.92), { to: [0, 1.1, 0.02], bone: id.jaw, uv: 10, col: (x, y, z, nx, ny, nz, o) => { o[0] = 0.3; o[1] = 0.1; o[2] = 0.11; } });
    for (const s of [-1, 1]) {
      W.spike([s * 0.052, 1.158, 0.05], [s * 0.42, 0.85, -0.05], s < 0 ? 0.06 : 0.125, 0.0185, { n: 6, s: s < 0 ? 4 : 6, ring: 0.09, pow: s < 0 ? 0.3 : 0.7, cut: s < 0 ? 0.6 : 0, curl: [s * 0.02, -0.03, -0.13], bone: id.head, sink: 1, col: HORN });
      for (const [a, l] of [[-0.42, 0.088], [0.06, 0.104], [0.55, 0.086]]) W.spike([s * (L.F[0] + Math.sin(a) * l), 0.015, L.F[2] + Math.cos(a) * l], [s * Math.sin(a), 0.1, Math.cos(a)], 0.034, 0.0072, { n: 5, s: 2, curl: [0, -0.32, 0], bone: id['rp' + (s > 0 ? 1 : 0)], col: HORN });
      FG.forEach((f, i) => { const a = f[1], b = f[2]; W.spike([s * (L.W[0] + b[0]), L.W[1] + b[1], L.W[2] + b[2]], [s * (b[0] - a[0]), b[1] - a[1], b[2] - a[2]], i ? 0.036 : 0.026, 0.0062, { n: 5, s: 2, curl: [0, 0, 0.14], bone: id['h' + (s > 0 ? 1 : 0)], col: HORN }); });
    }
    W.spike([0, 0.47, -0.575], [0, 0.55, -0.8], 0.085, 0.021, { n: 4, s: 3, pow: 1.1, z: 0.35, bone: id.t2, col: HORN }); for (const s of [-1, 1]) W.spike([0, 0.475, -0.585], [s * 0.9, 0.1, 0.35], 0.034, 0.009, { n: 4, s: 2, z: 0.5, bone: id.t2, col: HORN });
    out.wet = W.done();
    const Y = new Flesh(IB); for (const s of [-1, 1]) Y.add(plain(new THREE.SphereGeometry(0.0074, 8, 6)), { to: [s * 0.0455, 1.1225, 0.02 + 0.0865], bone: id.head, uv: 1, col: (x, y, z, nx, ny, nz, o) => { o[0] = o[1] = o[2] = 1; } });
    out.eye = Y.done();
    out.K = {
      bones: IB, big: 0.72, up: true, back: [0, -0.45, -0.9], at: (t, a) => skinAt(all, spine(t), [Math.sin(a), 0.35 * (1 - t) * (1 - t), -Math.cos(a)], 0.35),
      horns: [-1, 1].map((s) => [[s * 0.055, 1.16, 0.035], [s * 0.75, 0.75, -0.1], id.head]), hornL: 0.85, hornR: 1.15,
      mask: (M, col) => M.add(carve((x, y, z) => smax(smax(all(x, y, z) - 0.0045, 1.107 + 0.02 * c01(Math.abs(x) / 0.08) + (vn(x * 90, 3, z * 90) - 0.5) * 0.012 - y, 0.004), -hyp((Math.abs(x) - 0.0455) * 0.8, (y - 1.126 - (Math.abs(x) - 0.045) * 0.42) * 1.35, z - 0.115) + 0.0205, 0.003), [-0.11, 1.09, 0.02], [0.11, 1.2, 0.18], 0.0122, 0.91), { bone: id.head, uv: 6, col: (x, y, z, nx, ny, nz, o) => { const c = col(0.4 + 0.5 * vn(x * 50, y * 50, z * 50)), cr = Math.abs(vn(x * 44 + 9, y * 44, z * 30) - 0.5) < 0.018 ? 0.45 : 1; o[0] = c[0] * cr; o[1] = c[1] * cr; o[2] = c[2] * cr; } }),
    };
    return out;
  };
  const impSolve = (J, inner, st) => {
    const id = IB.id, hips = J.torso.parent, F = V(), H = V(), foot = V(), pole = V(), qk = new THREE.Quaternion(), qh = new THREE.Quaternion();
    const D = [-1, 1].map((s) => { const m = (p) => side(p, s); return { a: [way(m(IL.S), m(iAt.el)), way(m(iAt.el), m(IL.W))], r: [way(m(IL.H), m(iAt.st)), way(m(iAt.st), m(iAt.hk)), way(m(iAt.hk), m(IL.F))] }; });
    return (R) => {
      const P = R.pos, Q = R.rot, q0 = Q[id.hips]; where(hips, inner, P[id.hips], q0); where(J.torso, inner, P[id.chest], Q[id.chest]); where(J.head, inner, P[id.head], Q[id.head]);
      hangOn(R, id.neck, id.chest); Q[id.neck].slerp(Q[id.head], 0.5); hangOn(R, id.jaw, id.head, st.jaw, 0, 0); for (const i of [0, 1]) hangOn(R, id['e' + i], id.head, 0.1 * st.ear, 0, (i ? -1 : 1) * 0.35 * st.ear);
      // (face down on the floor: its tail lies down with it)
      const pr = Math.max(0, -_up.set(0, 0, 1).applyQuaternion(q0).y); hangOn(R, id.t0, id.hips, st.tx - pr * 1.05, 0, 0); Q[id.t0].multiply(_q.setFromEuler(_e.set(0, st.ty * 0.6, 0))); hangOn(R, id.t1, id.t0, st.tx * 0.6, st.ty, 0); hangOn(R, id.t2, id.t1, st.tx * 0.5, st.ty * 1.2, 0);
      for (const i of [0, 1]) {
        const s = i ? 1 : -1, d = D[i], hip = J.L[i]; where(hip.kn, inner, foot, qk); foot.add(_w.set(0, -0.275, 0).applyQuaternion(qk)); const flat = flatness(Math.max(foot.y, 0), 0.12, q0);
        H.set(s * IL.H[0], IL.H[1] - 0.55, IL.H[2]).applyQuaternion(q0).add(P[id.hips]); F.set(foot.x + s * 0.012, Math.max(foot.y, 0.003) + 0.053, foot.z - 0.02);
        goat(R, id['ru' + i], id['rl' + i], id['rm' + i], id['rp' + i], H, F, q0, d.r, IL, pole.set(s * 0.25, 0, 1).applyQuaternion(q0), flat, 0.8);
        // the arm: the hand where the joint has it, the elbow out behind
        where(J.arms[i].hand, inner, F, qh); H.set(s * IL.S[0], IL.S[1] - 0.6, IL.S[2]).applyQuaternion(Q[id.chest]).add(P[id.chest]); where(J.arms[i].sh, inner, foot, qk);
        const h = id['h' + i]; two(R, id['u' + i], id['l' + i], h, H, F, Q[id.chest], d.a, IL.la, IL.lb, pole.set(s * 0.45, 0, -1).applyQuaternion(qk)); Q[h].copy(Q[id['l' + i]]).slerp(qh, 0.55);
      }
    };
  };
  B.impA = function (root, M, opts, def) {
    const hips = X.joint(root, 0, 0.55, 0), torso = X.joint(hips, 0, 0.05, 0), head = X.joint(torso, 0, 0.5, 0.02), arms = [-1, 1].map((s) => { const sh = X.joint(torso, s * 0.2, 0.32, 0); return { sh, hand: X.joint(sh, 0, -0.32, 0) }; }), L = [-1, 1].map((s) => { const hip = X.joint(hips, s * 0.1, 0, 0); return { hip, kn: X.joint(hip, 0, -0.275, 0) }; });
    const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0xff8030, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); orb.scale.setScalar(0.001); arms[1].hand.add(orb);
    const J = { torso, head, L, arms, orb }, st = { jaw: 0.1, ear: 0, tx: 0, ty: 0 }, rig = new Rig(IB, impSolve(J, root, st));
    dress(M.skin, 'fa_hide', { roughness: 0.95 }); dress(M.tooth, null, { roughness: 0.4 }); M.tooth.color.set(0xffffff); M.eye.emissiveIntensity = 1.05; M.eye.roughness = 0.2;
    hang('imp', root, M, opts, def, rig, new THREE.Sphere(V(0, 0.6, 0), 1));
    return {
      J, h: 1.15, r: 0.32, rig,
      noCore: true, hits: hitBy(root, rig, { n: head, r: 0.17, part: 'head', o: V(0, -0.02, -0.02) }, [['chest', 0.185, 0, 0.85, -0.06], ['hips', 0.18, 0, 0.54, -0.01], ['rp0', 0.1, -0.12, 0.06, -0.03, 2], ['h0', 0.1, -0.19, 0.58, 0, 2], ['ru0', 0.1, -0.1, 0.33, 0.02, 2], ['u0', 0.1, -0.22, 0.79, -0.08, 2], ['t1', 0.1, 0, 0.41, -0.36]]),
      orn: { head, back: torso, backZ: [0, 0], backY: 0.3 },
      // never still: the head cocked this way and that, the ears going, the tail switching
      animate(a) {
        const w = a.walk, mv = a.mv, t = a.t, tw = Math.pow(0.5 + 0.5 * Math.sin(t * 1.7), 12), idle = 1 - mv;
        for (const i of [0, 1]) { const p = w + i * Math.PI; L[i].hip.rotation.x = Math.sin(p) * 0.8 * mv; L[i].hip.rotation.y = L[i].hip.rotation.z = 0; L[i].kn.rotation.x = Math.max(0, -Math.cos(p - 0.35)) * 0.95 * mv; }
        arms[0].sh.rotation.x = -Math.sin(w) * 0.6 * mv - 0.5 * idle - a.wind * 0.5; arms[1].sh.rotation.x = Math.sin(w) * 0.6 * mv - 0.42 * idle * (1 - a.wind) - a.wind * 2.6 + a.atk * 3.2;
        for (const i of [0, 1]) { arms[i].sh.rotation.z = (i ? 1 : -1) * (0.1 + 0.04 * Math.sin(t * 2.3 + i)); arms[i].hand.rotation.x = -0.25 - 0.2 * Math.sin(t * 2.9 + i * 2) * idle; }
        orb.scale.setScalar(0.001 + a.wind * 0.5);
        torso.rotation.x = 0.36 - 0.1 * a.wind - a.flinch * 0.4 + 0.02 * Math.sin(t * 5.2); torso.rotation.y = Math.sin(w) * 0.12 * mv; head.rotation.x = -0.32 + 0.1 * a.wind + 0.05 * Math.sin(t * 3.1); head.rotation.z = Math.sin(t * 2) * 0.1 + 0.12 * tw; head.rotation.y = 0.16 * Math.sin(t * 0.9) * idle;
        hips.position.y = 0.55 - 0.035 * idle + Math.abs(Math.sin(w)) * 0.04 * mv;
        st.jaw = 0.1 + 0.32 * a.wind + 0.3 * a.atk + 0.25 * a.flinch + 0.06 * Math.max(0, Math.sin(t * 6.1)) * idle; st.ear = 0.6 * a.wind + 0.7 * mv + tw * 0.8 - 0.3 * a.atk; st.tx = 0.12 * Math.sin(t * 2.2) - 0.25 * mv - 0.3 * a.wind; st.ty = 0.3 * Math.sin(t * 2.7) + 0.25 * Math.sin(w) * mv;
      },
    };
  };

  // ================================================================ オーガ
  // A mountain of dead-grey meat that has been hurt often and never minded: a hump of back and shoulders higher than its own head, which
  // hangs out before it, small, low-browed, the under jaw thrust out with one tusk whole and one snapped; forearms thicker than its thighs;
  // a belly that hangs over the belt and comes after it when it moves; short bowed legs. Lumps, old cuts sewn up with cord, the stubs of
  // what others left in its back; an iron cuff with the end of its chain at one wrist, in the other hand the butt of a tree bound in iron.
  const OL = { la: 0.5, lb: 0.485, H: [0.25, 1.09, 0], F: [0.33, 0.115, -0.03], S: [0.62, 2.15, 0], E: [0.62, 1.47, 0], W: [0.62, 0.81, 0] };
  const oK = twoAt(OL.H, OL.F, OL.la, OL.lb, [0.3, 0, 1]);
  const OB = kit((b) => {
    b('hips', [0, 1.25, 0], [0, 1.2, 0], [0, 1.3, 0], 0.3, ['chest', 'gut', 'a0', 'a1'], 0.3);
    b('chest', [0, 1.45, 0], [0, 1.8, -0.04], [0, 2.2, -0.14], 0.4, ['hips', 'gut', 'neck', 'u0', 'u1'], 0.25);
    b('gut', [0, 1.6, 0.1], [0, 1.45, 0.24], [0, 1.6, 0.22], 0.27, ['hips', 'chest'], 0.35);
    b('neck', [0, 2.25, 0.06], [0, 2.3, 0.08], [0, 2.4, 0.16], 0.17, ['chest', 'head'], 0.3);
    b('head', [0, 2.45, 0.25], [0, 2.47, 0.24], [0, 2.52, 0.3], 0.18, ['neck'], 0.2);
    b('jaw', [0, 2.43, 0.27], null, null, 0);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, p = (q) => side(q, s), W = p(OL.W), F = p(OL.F), E0 = p(OL.E);
      b('u' + i, p(OL.S), [s * 0.6, 2.1, 0], E0, 0.17, ['chest', 'l' + i], 0.35); b('l' + i, E0, E0, W, 0.13, ['u' + i, 'h' + i], 0.3); b('h' + i, W, [W[0], 0.8, 0], [W[0], 0.7, 0], 0.13, ['l' + i], 0.25);
      b('a' + i, p(OL.H), p(OL.H), p(oK), 0.18, ['hips', 'b' + i], 0.35); b('b' + i, p(oK), p(oK), F, 0.12, ['a' + i, 'f' + i], 0.3); b('f' + i, F, [F[0], 0.05, F[2]], [F[0], 0.04, F[2] + 0.2], 0.11, ['b' + i], 0.25);
    }
    b('c0', [0, 1.17, 0.3], null, null, 0); b('c1', [0, 1.17, -0.26], null, null, 0); b('club', OL.W, null, null, 0); b('n0', [-0.62, 0.95, 0.12], null, null, 0);
  });
  const bruteGeo = () => {
    const S = SS(), smin = S.smin, smax = S.smax, L = OL, id = OB.id, W0 = L.W, E0 = L.E;
    const torso = (ax, y, z) => {
      let d = S.ell(ax, y, z, 0, 1.2, 0, 0.37, 0.22, 0.29);
      d = smin(d, S.ell(ax, y, z, 0, 1.52, 0.13, 0.41, 0.3, 0.36), 0.1);
      // (the belly, hanging: over the belt, a crease under it)
      d = smin(d, S.ell(ax, y, z, 0, 1.4, 0.25, 0.34, 0.2, 0.26), 0.07);
      d = smin(d, S.ell(ax, y, z, 0, 1.88, -0.02, 0.48, 0.4, 0.35), 0.1);
      d = smin(d, S.ell(ax, y, z, 0, 2.22, -0.17, 0.47, 0.33, 0.31), 0.12);
      // the breast, slack; the slabs of the back; the yoke of the shoulders up to the neck
      d = smin(d, S.ell(ax, y + (ax - 0.23) * 0.2, z, 0.24, 2.01, 0.215, 0.25, 0.17, 0.125), 0.055); d = smin(d, S.ell(ax, y, z, 0.25, 1.9, 0.25, 0.17, 0.05, 0.085), 0.05);
      d = smin(d, S.ell(ax, y, z, 0.33, 1.95, -0.23, 0.2, 0.34, 0.16), 0.07);
      d = smin(d, S.cone(ax, y, z, 0.06, 2.42, -0.1, 0.52, 2.28, -0.05, 0.13, 0.17), 0.09);
      d = smin(d, S.cone(ax, y, z, 0, 2.18, 0.02, 0, 2.42, 0.19, 0.2, 0.165), 0.08);
      // the furrow of the spine and of the breast bone; folds at the flank and under the breast
      d += 0.03 * Math.exp(-ax * ax * 620) * (z < 0 ? sm((2.3 - y) / 0.3) * sm((y - 1.25) / 0.2) : sm((y - 1.75) / 0.1) * sm((2.15 - y) / 0.1));
      if (ax > 0.16) d += 0.02 * sm((ax - 0.16) / 0.14) * c01((y - 1.4) / 0.08) * c01((1.86 - y) / 0.08) * (0.5 - 0.5 * Math.cos((y + z * 0.35 + ax * 0.2) * 6.2832 / 0.145));
      return d;
    };
    const arm = (ax, y, z) => {
      let d = S.ell(ax, y, z, 0.62, 2.15, 0, 0.225, 0.235, 0.245);
      d = smin(d, S.cone(ax, y, z, 0.62, 2.1, 0, E0[0], E0[1], E0[2], 0.165, 0.125), 0.06);
      d = smin(d, S.ell(ax, y, z, 0.6, 1.84, 0.075, 0.125, 0.2, 0.12), 0.045); d = smin(d, S.ell(ax, y, z, 0.655, 1.8, -0.075, 0.125, 0.235, 0.125), 0.045);
      d = smin(d, S.sph(ax, y, z, 0.635, 1.46, -0.055, 0.1), 0.05);
      // the forearm: broader than the arm above it, two bellies of muscle, then all cord down to the wrist
      d = smin(d, S.cone(ax, y, z, E0[0], E0[1], E0[2], W0[0], W0[1], W0[2], 0.13, 0.095), 0.05);
      d = smin(d, S.ell(ax, y, z, 0.675, 1.25, 0.035, 0.125, 0.235, 0.135), 0.05); return smin(d, S.ell(ax, y, z, 0.565, 1.22, -0.02, 0.115, 0.22, 0.13), 0.05);
    };
    const leg = (ax, y, z) => {
      const F = L.F, K = oK; let d = S.cone(ax, y, z, L.H[0], L.H[1], L.H[2], K[0], K[1], K[2], 0.215, 0.13);
      d = smin(d, S.ell(ax, y, z, lerp(L.H[0], K[0], 0.5), lerp(L.H[1], K[1], 0.5), lerp(L.H[2], K[2], 0.5) + 0.06, 0.155, 0.23, 0.13), 0.05);
      d = smin(d, S.ell(ax, y, z, K[0], K[1] + 0.005, K[2] + 0.05, 0.095, 0.1, 0.085), 0.04);
      d = smin(d, S.cone(ax, y, z, K[0], K[1], K[2], F[0], F[1], F[2], 0.12, 0.085), 0.05);
      return smin(d, S.ell(ax, y, z, lerp(K[0], F[0], 0.36), lerp(K[1], F[1], 0.36), lerp(K[2], F[2], 0.36) - 0.05, 0.12, 0.18, 0.115), 0.05);
    };
    const TOE = [[-0.085, 0.052, 0.27], [-0.012, 0.047, 0.29], [0.055, 0.043, 0.272], [0.112, 0.038, 0.235]];
    const foot = (ax, y, z) => {
      const u = ax - L.F[0], w = z - L.F[2]; if (y > 0.34 || Math.abs(u) > 0.3 || w > 0.46 || w < -0.3) return 1e9;
      let d = S.ell(u, y, w, 0.0, 0.06, -0.03, 0.098, 0.082, 0.115); d = smin(d, S.ell(u, y, w, 0.005, 0.066, 0.12, 0.128, 0.068, 0.14), 0.05);
      TOE.forEach(([x, r, q], i) => { d = smin(d, S.cap(u, y, w, x * 0.9, r + 0.012, q - 0.09, x, r - 0.004, q, r), 0.018); }); return smax(d, 0.004 - y, 0.012);
    };
    // a hand shut: round a shaft that goes along z (right), or on nothing, half open (left)
    const FR = [-0.098, -0.032, 0.034, 0.096].map((z, i) => [[0.075, -0.045, z * 0.95], [0.03, -0.118, z], [-0.062, -0.098, z], [-0.083, -0.022, z * 0.96]]);
    const FL = [-0.105, -0.035, 0.036, 0.105].map((z, i) => [[0.055, -0.065, z * 0.9], [0.066, -0.15, z * 1.1], [0.042, -0.225 + (i % 3 ? 0 : 0.022), z * 1.1], [-0.012, -0.262 + (i % 3 ? 0 : 0.026), z * 1.04]]);
    const TR = [[0.045, 0.055, 0.105], [-0.05, 0.045, 0.135], [-0.092, -0.03, 0.115]], TL = [[0.03, 0.01, 0.12], [-0.03, -0.07, 0.162], [-0.05, -0.145, 0.162]];
    const hand = (x, y, z) => {
      const ax = Math.abs(x), u = ax - W0[0], v = y - W0[1], w = z - W0[2]; if (v > 0.2 || v < -0.3 || Math.abs(u) > 0.24 || Math.abs(w) > 0.26) return 1e9; const r = x > 0;
      let d = r ? S.ell(u, v, w, 0.055, 0.035, 0, 0.066, 0.1, 0.126) : S.ell(u, v, w, 0.04, -0.005, 0, 0.066, 0.108, 0.125); d = smin(d, S.sph(u, v, w, 0, 0.095, 0, 0.085), 0.045);
      for (const f of r ? FR : FL) d = smin(d, S.chain(u, v, w, f, 0.041, 0.036, 0.014), 0.014); return smin(d, S.chain(u, v, w, r ? TR : TL, 0.044, 0.037, 0.018), 0.02);
    };
    // ---- the head, about (0, 2.45, 0.25)
    const HY = 2.45, HZ = 0.25, lipY = (z) => -0.098 + 0.05 * sm((0.12 - z) / 0.14);
    const skull = (x, y0, z0) => {
      const y = y0 - HY, z = z0 - HZ, ax = Math.abs(x);
      let d = S.ell(ax, y, z, 0, 0.055, -0.03, 0.158, 0.135, 0.185); d = smin(d, S.ell(ax, y, z, 0, -0.03, 0.09, 0.148, 0.095, 0.115), 0.05);
      // one ridge of bone over both eyes, sagging in its middle; cheeks; the nose, broken more than once
      d = smin(d, S.chain(ax, y, z, [[0, 0.052, 0.168], [0.075, 0.066, 0.165], [0.148, 0.04, 0.085]], 0.034, 0.036, 0.02), 0.022);
      d = smin(d, S.chain(ax, y, z, [[0.085, -0.03, 0.155], [0.145, -0.03, 0.08], [0.15, 0.0, -0.03]], 0.033, 0.032, 0.02), 0.03);
      d = smin(d, S.cap(x - 0.008, y, z, 0, 0.035, 0.17, 0, -0.035, 0.205, 0.026), 0.02); d = smin(d, S.ell(ax, y, z, 0.036, -0.045, 0.195, 0.036, 0.03, 0.036), 0.016);
      d = smax(d, -S.ell(ax - (y + 0.05) * 0.4, y, z, 0.027, -0.058, 0.232, 0.0135, 0.0155, 0.032), 0.008);
      d = smax(d, -S.ell(ax, y - (ax - 0.075) * 0.28, z, 0.077, 0.014, 0.192, 0.041, 0.0215, 0.052), 0.013);
      if (y > 0.07 && z > 0) d += 0.0065 * sm(z / 0.06) * Math.sin((y + ax * ax * 1.6) * 6.2832 / 0.036) * c01((0.13 - ax) / 0.05);
      if (y < 0 && z > 0.04) d += 0.004 * c01(-y / 0.04) * Math.sin(Math.atan2(ax, z - 0.04) * 24);
      return smax(d, lipY(z) - y, 0.012);
    };
    const trunk = (ax, y, z) => { let d = y > 0.82 ? torso(ax, y, z) : 1e9; if (y < 1.5) d = smin(d, leg(ax, y, z), 0.07); return y < 0.34 ? smin(d, foot(ax, y, z), 0.045) : d; };
    // (which of the two a place belongs to: below the shoulder an arm and the flank by it are strangers)
    const apart = (x, y, z) => { const ax = Math.abs(x); if (ax < 0.25 || y > 2.12) return null; const k = c01((2.12 - y) / 0.3) * 4, a = Math.min(arm(ax, y, z), hand(x, y, z)), b = trunk(ax, y, z), q = c01((a - b) / 0.08 + 0.5); return [(1 - q) * k, q * k]; };
    // (growths under the hide, on the hump and the one shoulder)
    const LUMP = [], rn = (i, k) => hsh(i, k, 613), rough = (d, x, y, z) => (d < 0.1 ? d + (fbm(x * 5 + 3, y * 5, z * 5) - 0.5) * 0.036 : d);
    const all = (x, y, z) => {
      const ax = Math.abs(x); let d = trunk(ax, y, z); if (ax > 0.28 && y > 0.55) { const k = 0.09 * sm((y - 1.62) / 0.3); d = k > 0.004 ? smin(d, arm(ax, y, z), k) : Math.min(d, arm(ax, y, z)); }
      if (ax > 0.36 && y < 1.02 && y > 0.5) { const h = hand(x, y, z); if (h < 1) d = Math.min(d, smin(arm(ax, y, z), h, 0.045)); } if (y > 2.2) d = smin(d, skull(x, y, z), 0.06);
      if (LUMP.length && y > 1.75 && z < 0.2 && d < 0.2) for (const l of LUMP) d = smin(d, S.sph(x, y, z, l[0], l[1], l[2], l[3]), 0.06);
      return rough(d, x, y, z);
    };
    // (below the arm pits the trunk and the arms are cut each by itself: the gap between them is narrower than a cell)
    const body = (x, y, z) => rough(trunk(Math.abs(x), y, z), x, y, z), sleeve = (x, y, z) => { const ax = Math.abs(x), h = y < 1.02 ? hand(x, y, z) : 1e9; return rough(h < 1 ? smin(arm(ax, y, z), h, 0.045) : arm(ax, y, z), x, y, z); };
    { const G0 = []; for (let i = 0; i < 12; i++) { const f = i < 5, p = f ? skinAt(all, [-0.6, 2.16, -0.02], [-0.45 - 0.5 * rn(i, 1), 0.85 * rn(i, 2) + 0.05, (rn(i, 3) - 0.5) * 1.7], 0.4) : skinAt(all, [0, 2.15, -0.1], [(rn(i, 1) - 0.35) * 1.7, rn(i, 2) * 0.85 - 0.2, -0.9], 0.7), r = 0.032 + 0.062 * rn(i, 4) * rn(i, 5); G0.push([...mad(p[0], p[1], -r * 0.2), r]); } LUMP.push(...G0); }
    // ---- its hide: the grey of old tallow, near black over the hump, bruised, chafed raw at the joints; caked to the shins
    const coat = (x, y, z, nx, ny, nz, o) => {
      const ax = Math.abs(x), p = fbm(x * 3.6 + 5, y * 3.6, z * 3.6), q = vn(x * 21, y * 21 + 3, z * 21), back = c01(0.42 - nz * 0.55 + ny * 0.42) * (y > 1.2 ? 1 : 0.6), v = lerp(1.06, 0.42, back) * (0.6 + 0.76 * p) * (0.86 + 0.28 * q); o[0] = v; o[1] = v * 0.98; o[2] = v * 0.93;
      // (the belly and the breast: paler, yellower, a net of blue veins; old bruises, plum and green)
      const bl = c01((nz - 0.1) / 0.6) * c01((0.44 - ax) / 0.16) * c01((y - 1.22) / 0.1) * c01((2.12 - y) / 0.2); mix3(o, 1.16, 1.08, 0.92, bl * 0.5); const ve = Math.abs(vn(x * 9 + 40, y * 7, z * 9) - 0.5); if (bl > 0.2 && ve < 0.03) mix3(o, 0.5, 0.56, 0.62, (1 - ve / 0.03) * 0.5 * bl);
      const br = c01((fbm(x * 4.2 + 30, y * 4.2, z * 4.2 + 8) - 0.58) * 9); mix3(o, 0.52, 0.34, 0.4, br * 0.6); const pale = c01((fbm(x * 5 + 70, y * 5, z * 5 + 18) - 0.62) * 9); mix3(o, 1.2, 1.14, 0.98, pale * 0.35);
      // (elbows, knees, knuckles, the shoulder that takes the club: rubbed to the raw)
      const raw = Math.max(c01(1.5 - hyp(ax - 0.64, y - 1.45, z + 0.15) / 0.08), c01(1.5 - hyp(ax - oK[0], y - oK[1], z - oK[2] - 0.13) / 0.07), c01(1.5 - hyp(ax - 0.67, y - 0.76, z) / 0.1), c01(1.3 - hyp(x - 0.62, y - 2.36, z) / 0.12) * 0.7); mix3(o, 0.92, 0.46, 0.38, raw * 0.55 * (0.4 + 0.9 * q));
      const ft = c01((0.62 - y) / 0.4) * (0.5 + 0.6 * p); mix3(o, 0.24, 0.2, 0.15, Math.min(0.9, ft)); const hd = c01((0.86 - y) / 0.14) * c01((ax - 0.42) / 0.05); mix3(o, 0.42, 0.33, 0.28, hd * 0.5);
      const a = ao(y < 1.62 ? (ax > 0.5 ? sleeve : body) : all, x, y, z, nx, ny, nz, 0.05); o[0] *= a; o[1] *= a; o[2] *= a;
    };
    const face = (x, y0, z0, nx, ny, nz, o) => {
      coat(x, y0, z0, nx, ny, nz, o); const y = y0 - HY, z = z0 - HZ, ax = Math.abs(x);
      mix3(o, 0.1, 0.07, 0.065, c01((0.05 - hyp(ax - 0.077, (y - (ax - 0.075) * 0.28 - 0.014) * 1.6, z - 0.165)) / 0.022) * 0.92);
      const fur = y > 0.07 && z > 0 ? c01(-Math.sin((y + ax * ax * 1.6) * 6.2832 / 0.036)) * c01((0.13 - ax) / 0.05) * sm(z / 0.06) : 0; o[0] *= 1 - fur * 0.4; o[1] *= 1 - fur * 0.42; o[2] *= 1 - fur * 0.42;
      const lp = y - lipY(z); if (z > -0.02) mix3(o, 0.3, 0.17, 0.15, c01((0.024 - lp) / 0.018) * 0.85); if (ny < -0.6 && lp < 0.02 && z > -0.03) mix3(o, 0.16, 0.05, 0.05, 0.9); if (hyp((ax - 0.027) * 1.3, y + 0.056, z - 0.21) < 0.024) mix3(o, 0.09, 0.05, 0.05, 0.9);
      // (an old burn over one side of it)
      const bn = c01((x - 0.03) / 0.05) * c01((fbm(x * 14, y * 14 + 9, z * 14) - 0.4) * 5) * c01((y + 0.08) / 0.04); mix3(o, 0.82, 0.5, 0.42, bn * 0.5);
    };
    const Fl = new Flesh(OB), hide = { col: coat, uv: 1.9 }, limb = { col: coat, uv: 1.9, up: () => true };
    Fl.apart = apart;
    const T = Object.assign({ own: [0, 9] }, hide), A = Object.assign({ own: [9, 0] }, limb), LG = Object.assign({ own: [0, 9] }, limb);
    Fl.add(carve(body, [-0.54, 0.98, -0.62], [0.54, 1.68, 0.66], 0.05, 0.94), T); Fl.add(carve(all, [-0.42, 1.6, -0.62], [0.42, 2.38, 0.66], 0.05, 0.94), hide);
    for (const s of [-1, 1]) {
      const bx = (f0, o, x0, y0, z0, x1, y1, z1, c, f, t) => Fl.add(carve(f0, [s < 0 ? -x1 : x0, y0, z0], [s < 0 ? -x0 : x1, y1, z1], c, f, t), o);
      bx(all, limb, 0.36, 1.6, -0.42, 0.96, 2.52, 0.4, 0.0425, 0.93, 1.35); bx(sleeve, A, 0.36, 0.93, -0.3, 0.9, 1.7, 0.3, 0.0425, 0.93, 1.35); bx(sleeve, A, 0.36, 0.48, -0.26, 0.88, 1.0, 0.28, 0.0265, 0.9);
      bx(body, LG, 0.0, 0.22, -0.34, 0.6, 1.08, 0.42, 0.045, 0.93, 1.3); bx(body, LG, 0.1, -0.03, -0.24, 0.56, 0.3, 0.38, 0.032, 0.915);
    }
    Fl.add(carve(all, [-0.42, 2.3, -0.56], [0.42, 2.66, 0.1], 0.05, 0.94), hide); Fl.add(carve(all, [-0.24, 2.28, 0.04], [0.24, 2.74, 0.52], 0.0215, 0.92), { col: face, uv: 2.6 });
    const jawF = (x, y0, z0) => {
      const y = y0 - HY, z = z0 - HZ, ax = Math.abs(x); let d = S.chain(ax, y, z, [[0.138, -0.05, 0.0], [0.134, -0.135, 0.075], [0.078, -0.168, 0.2], [0, -0.166, 0.226]], 0.046, 0.05, 0.02); d = smin(d, S.ell(ax, y, z, 0, -0.196, 0.2, 0.082, 0.045, 0.05), 0.03); d = smin(d, S.ell(ax, y, z, 0, -0.165, 0.08, 0.11, 0.04, 0.13), 0.04);
      return smax(d + (fbm(x * 12, y * 12 + 5, z * 12) - 0.5) * 0.012, y + 0.128 - 0.075 * sm((0.1 - z) / 0.12), 0.012);
    };
    Fl.add(carve(jawF, [-0.21, 2.18, 0.16], [0.21, 2.46, 0.56], 0.0225, 0.92), { bone: id.jaw, uv: 2.6, col: (x, y, z, nx, ny, nz, o) => { coat(x, y, z, nx, ny, nz, o); const a = ao(jawF, x, y, z, nx, ny, nz, 0.03); o[0] *= a * 1.05; o[1] *= a; o[2] *= a; if (y - HY > -0.15 + 0.075 * sm((0.12 - z + HZ) / 0.12)) mix3(o, 0.26, 0.1, 0.09, 0.85); } });
    for (const s of [-1, 1]) {
      const m = new THREE.Matrix4().compose(V(s * 0.145, HY + 0.02, HZ - 0.04), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.75, s * 0.9, -s * 1.25, 'YXZ')), V(1, 1, 1)), g = ear(s > 0 ? 0.1 : 0.17, 0.052, 0.9, s > 0 ? (u, i) => (i % 2 ? 0.7 : 1) : (u, i) => 1 - (Math.abs(u - 0.33) < 0.2 ? 0.4 : 0));
      Fl.add(plain(g), { at: m, bone: id.head, uv: 3, col: (x, y, z, nx, ny, nz, o) => { const q = fbm(x * 30, y * 20, z * 30); o[0] = 0.5 + 0.4 * q; o[1] = 0.42 + 0.36 * q; o[2] = 0.38 + 0.34 * q; if (nz > 0.1) mix3(o, 0.5, 0.26, 0.24, 0.5); } });
    }
    // a few long coarse hairs on the hump
    let k = 0;
    for (let i = 0; i < 64; i++) { k++; const [p, n] = skinAt(all, [0, 2.12, -0.08], [(rn(k, 1) + rn(k, 6) - 1) * 0.75, 1.05 - 1.35 * rn(k, 2), -0.8], 0.8); Fl.lock(p, n, lay(n, [(rn(k, 7) - 0.5) * 0.5, -1, -0.15], 0.28 + 0.4 * rn(k, 3)), 0.1 + 0.13 * rn(k, 4), 0.0075, 0.1, [0.34, 0.31, 0.27], [0.6, 0.55, 0.47], { twist: rn(k, 5) - 0.5, flat: true }); }
    // old cuts, sewn: across the belly, down the breast, over the back
    const cuts = [[[0, 1.62, 0.1], [-0.75, 0.55, 1], [0.8, -0.35, 1], 13], [[0.1, 1.95, 0], [0.1, 0.5, 1], [0.75, -0.75, 1], 9], [[0, 2.0, -0.1], [-0.9, 0.5, -1], [0.15, -0.55, -1], 10]], ST = [];
    for (const [o, a, b, n] of cuts) { const P = []; for (let i = 0; i <= n; i++) { const t = i / n, w = 0.05 * Math.sin(i * 1.7); P.push(skinAt(all, o, [lerp(a[0], b[0], t) + w * 0.4, lerp(a[1], b[1], t) + w, lerp(a[2], b[2], t)], 0.8)); } Fl.crack(P, 0.019, [0.3, 0.1, 0.09], [0.78, 0.6, 0.53], 0.005); for (let i = 1; i < n; i++) ST.push([P[i], P[i + 1][0]]); }
    const out = { hide: (Fl.gain = 0.92, Fl).done() };

    // ---- tusks, teeth, nails; iron: the cuff and its chain, the bands and the nails of the club, what is left in its back
    const W = new Flesh(OB), TK = (t) => mix([0.34, 0.24, 0.15], [0.8, 0.72, 0.54], c01(t * 1.7)), NAIL = (t) => mix([0.16, 0.13, 0.1], [0.42, 0.37, 0.28], t), iron = (q) => { const v = 0.15 + 0.13 * q; return [v * (1 + 0.35 * (q < 0.42 ? 1 : 0)), v * 0.93, v * 0.88]; }, IR = (x, y, z, nx, ny, nz, o) => { const c = iron(fbm(x * 26, y * 26, z * 26)); o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; };
    const hd = (x, y, z) => [x, HY + y, HZ + z];
    W.spike(hd(-0.098, -0.13, 0.198), [-0.22, 1, 0.22], 0.2, 0.031, { n: 7, s: 5, pow: 0.7, curl: [0.05, 0.02, -0.1], bone: id.jaw, col: TK }); W.spike(hd(0.098, -0.13, 0.198), [0.25, 1, 0.25], 0.085, 0.031, { n: 7, s: 2, pow: 0.25, cut: 0.62, bone: id.jaw, col: (t) => (t > 0.95 ? [0.74, 0.64, 0.44] : TK(t * 0.6)) });
    for (let i = 0; i < 7; i++) { if (i === 4) continue; const t = (i - 3) / 3; W.spike(hd(t * 0.066, -0.13, 0.24 - 0.02 * t * t), [(rn(i, 21) - 0.5) * 0.4, 1, 0.15], 0.042 + 0.022 * rn(i, 22), 0.0145, { n: 5, s: 2, pow: 0.4, cut: 0.6, bone: id.jaw, col: (q) => TK(q * 0.75) }); }
    for (let i = 0; i < 8; i++) { const t = (i - 3.5) / 3.5; W.spike(hd(t * 0.1, -0.09 + 0.012 * t * t, 0.178 - 0.05 * t * t), [(rn(i, 31) - 0.5) * 0.4, -1, 0.05], 0.04 + 0.025 * rn(i, 32), 0.0145, { n: 5, s: 2, pow: 0.5, cut: 0.45, bone: id.head, col: (q) => TK(q * 0.7) }); }
    { const A = []; for (let i = 0; i <= 8; i++) { const t = i / 4 - 1; A.push(V(...hd(t * 0.12, -0.134 + 0.03 * t * t, 0.222 - 0.09 * t * t))); } W.add(plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(A), 12, 0.0165, 5, false)), { bone: id.jaw, uv: 8, col: (x, y, z, nx, ny, nz, o) => { const q = vn(x * 70, y * 70, z * 70); o[0] = 0.24 + 0.14 * q; o[1] = 0.075 + 0.05 * q; o[2] = 0.07 + 0.05 * q; } }); }
    W.add(carve((x, y, z) => S.ell(x, y, z, 0, -0.122, 0.1, 0.055, 0.02, 0.09), [-0.075, -0.16, -0.01], [0.075, -0.09, 0.21], 0.026, 0.92), { to: [0, HY, HZ], bone: id.jaw, uv: 5, col: (x, y, z, nx, ny, nz, o) => { o[0] = 0.3; o[1] = 0.1; o[2] = 0.1; } });
    for (const s of [-1, 1]) TOE.forEach(([x, r, q], i) => { W.spike([s * (L.F[0] + x), r + 0.012, L.F[2] + q + r * 0.62], [0, 0.1, 1], 0.052, r * 0.6, { n: 6, s: 2, pow: 0.35, cut: 0.55, z: 0.5, turn: 1.5708, bone: id['f' + (s > 0 ? 1 : 0)], col: NAIL }); });
    FL.forEach((f) => { const a = f[2], b = f[3]; W.spike([-(W0[0] + b[0]), W0[1] + b[1], W0[2] + b[2]], [-(b[0] - a[0]), b[1] - a[1], b[2] - a[2]], 0.052, 0.021, { n: 6, s: 2, pow: 0.4, cut: 0.4, z: 0.6, bone: id.h0, col: NAIL }); });
    const ring = (R, r, q, sides) => plain(new THREE.TorusGeometry(R, r, sides || 5, q || 12));
    { const m = new THREE.Matrix4().makeRotationX(Math.PI / 2); W.add(ring(0.118, 0.03, 14, 6), { at: m.clone().setPosition(-0.62, 0.965, 0), bone: id.l0, uv: 5, col: IR }); W.add(plain(new THREE.BoxGeometry(0.05, 0.07, 0.05)), { to: [-0.62, 0.965, 0.13], bone: id.l0, uv: 5, col: IR });
      for (let i = 0; i < 5; i++) { const g = new THREE.Matrix4().compose(V(-0.62, 0.9 - i * 0.062, 0.155), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i % 2 ? 0.2 : 1.7, 0.1 * (i % 3 - 1))), V(0.7, 1.15, 0.8)); W.add(ring(0.034, 0.0105, 8, 4), { at: g, bone: id.n0, uv: 8, col: IR }); } }
    for (const [[p, n], q] of ST) { const d = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), c = cross(d, n); W.spike(mad(mad(p, c, -0.03), n, 0.02), c, 0.06, 0.0056, { n: 4, s: 1, cut: 0.9, sink: 0, col: () => [0.13, 0.1, 0.08] }); }
    const wood = (t) => mix([0.24, 0.17, 0.11], [0.36, 0.27, 0.18], t);
    for (const [o, d, l, r] of [[[0.12, 2.2, -0.15], [0.45, 0.75, -1], 0.3, 0.0125], [[-0.18, 2.0, -0.1], [-0.35, 0.35, -1], 0.22, 0.0125], [[0.2, 1.9, -0.1], [0.7, 0.25, -1], 0.16, 0.0125]]) { const [p, n] = skinAt(all, o, d, 0.8); W.spike(p, unit(mad(d, n, 0.4)), l, r, { n: 5, s: 2, pow: 0.02, cut: 0.95, sink: 2, col: wood }); }
    // (a sword left standing in the hump: half its blade, the guard bent, the grip, the pommel)
    { const [p, n] = skinAt(all, [-0.12, 2.28, -0.1], [-0.5, 0.9, -0.75], 0.8), d = unit(mad([-0.3, 0.8, -0.5], n, 0.3)), at = (h, z, sx) => new THREE.Matrix4().compose(V(...mad(p, d, h)), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...d)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.5, z || 0))), V(sx || 1, 1, 1)), lt = (x, y, z, nx, ny, nz, o) => { const v = 0.2 + 0.12 * Math.sin(y * 260); o[0] = v; o[1] = v * 0.8; o[2] = v * 0.64; };
      W.add(plain(new THREE.CylinderGeometry(0.036, 0.034, 0.2, 4, 1, true)), { at: at(0.07).multiply(new THREE.Matrix4().makeScale(1, 1, 0.2)), bone: id.chest, uv: 5, col: IR }); W.add(plain(new THREE.CylinderGeometry(0.013, 0.017, 0.24, 6)), { at: at(0.17, Math.PI / 2 + 0.12), bone: id.chest, uv: 5, col: IR });
      W.add(plain(new THREE.CylinderGeometry(0.0155, 0.017, 0.15, 6, 1, true)), { at: at(0.25), bone: id.chest, uv: 5, col: lt }); W.add(plain(new THREE.SphereGeometry(0.029, 7, 5)), { at: at(0.345), bone: id.chest, uv: 5, col: IR }); }

    // ---- cloth, leather, wood: the belt, the hides that hang from it, the wrapping of the forearm, the club
    const Gr = new Flesh(OB), at0 = (y, a, out) => { const [p, n] = skinAt(body, [0, y, 0.02], [Math.sin(a), 0, Math.cos(a)], 0.8); return mad(p, n, out); };
    const lea = (x, y, z, nx, ny, nz, o) => { const q = fbm(x * 11, y * 11, z * 11), e = c01((1.0 - y) / 0.35); const v = (0.5 + 0.55 * q) * (1 - 0.4 * e); o[0] = v; o[1] = v * 0.94; o[2] = v * 0.86; };
    { const A = []; for (let i = 0; i < 18; i++) { const p = at0(1.185 - 0.05 * Math.cos(i / 18 * 6.2832), i / 18 * 6.2832, 0.012); A.push(V(p[0], p[1], p[2])); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(A, true), 30, 0.036, 6, true); Gr.add(plain(g), { bone: id.hips, uv: 2, col: lea }); W.add(ring(0.066, 0.016, 10, 5), { to: [0, 1.135, at0(1.135, 0, 0.05)[2]], bone: id.hips, uv: 5, col: IR }); }
    for (const [a0, a1, l, b, sd] of [[-0.95, 0.95, 0.56, 'c0', 5], [-0.5, 0.62, 0.42, 'c0', 23], [Math.PI - 0.95, Math.PI + 0.95, 0.56, 'c1', 9]]) { const A = [], fr = b === 'c0', o = sd === 23 ? 0.055 : 0.03; for (let i = 0; i <= 10; i++) A.push(at0(1.17, lerp(a0, a1, i / 10), o)); Gr.add(plain(rag(A, [0, -1, fr ? 0.1 : -0.1], l, 4, sd, (u, v) => [0, 0, (fr ? 1 : -1) * 0.03 * v * Math.sin(u * 15 + sd)])), { uv: 2.2, col: (x, y, z, nx, ny, nz, o2) => { lea(x, y, z, nx, ny, nz, o2); if (sd === 23) mix3(o2, 0.62, 0.52, 0.4, 0.4); }, bone: id[b] }); }
    // (hair left on the hide's edge, and at the wrapping)
    for (let i = 0; i < 5; i++) { const y = 1.13 - i * 0.052, r = 0.128 - i * 0.004; Gr.add(plain(new THREE.TorusGeometry(r, 0.026, 5, 12)), { at: new THREE.Matrix4().compose(V(0.622, y, 0.012), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.12 * (i % 2 ? 1 : -1), 0.1 * (i % 3 - 1), 0)), V(1, 1, 1.35)), bone: id.l1, uv: 3, col: lea }); }
    const clubF = (x, y, z) => { const r = z < 0.5 ? lerp(0.05, 0.066, c01((z + 0.2) / 0.7)) : 0.066 + 0.098 * sm((z - 0.5) / 0.36); let d = hyp(x, y, Math.max(0, z - 1.1, -0.2 - z) * 1.1) - r * (1 - 0.3 * c01((z - 1.05) / 0.12)); if (z < 0.4) d = smin(d, S.ell(x, y, z, 0, 0, -0.2, 0.076, 0.07, 0.05), 0.03); d = smin(d, S.sph(x, y, z, 0.12, 0.06, 0.76, 0.07), 0.05); d = smin(d, S.sph(x, y, z, -0.1, -0.09, 1.0, 0.075), 0.05); d = smin(d, S.cone(x, y, z, 0.05, 0.1, 0.9, 0.1, 0.24, 0.95, 0.06, 0.035), 0.04); return z > 0.45 ? d + (fbm(x * 9, y * 9 + 4, z * 5) - 0.5) * 0.045 : d; };
    Gr.add(carve(clubF, [-0.26, -0.26, 0.4], [0.26, 0.32, 1.26], 0.042, 0.92), { to: W0, bone: id.club, uv: 2.4, col: (x, y, z, nx, ny, nz, o) => { const q = fbm(x * 16, y * 16, z * 4), a = ao(clubF, x, y, z, nx, ny, nz, 0.03), v = (0.36 + 0.6 * q) * a; o[0] = v; o[1] = v * 0.92; o[2] = v * 0.82; mix3(o, 0.24, 0.09, 0.07, c01((z - 0.8) / 0.3) * c01((q - 0.45) * 6) * 0.6); } });
    Gr.add(carve(clubF, [-0.1, -0.1, -0.28], [0.1, 0.1, 0.45], 0.034, 0.85), { to: W0, bone: id.club, uv: 2.4, col: (x, y, z, nx, ny, nz, o) => { const v = 0.4 + 0.35 * fbm(x * 30, y * 30, z * 5); o[0] = v; o[1] = v * 0.9; o[2] = v * 0.8; } });
    for (const [z, r] of [[0.64, 0.136], [0.98, 0.196]]) W.add(plain(new THREE.CylinderGeometry(r, r * 0.98, 0.055, 14, 1, true)), { at: new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(W0[0], W0[1], W0[2] + z), bone: id.club, uv: 4, col: IR });
    for (let i = 0; i < 11; i++) { const a = i * 2.4, z = 0.72 + 0.44 * (i / 10), d = [Math.cos(a), Math.sin(a), 0.12], q = skinAt(clubF, [0, 0, z], d, 0.4)[0]; W.spike([W0[0] + q[0], W0[1] + q[1], W0[2] + q[2]], d, 0.075 + 0.05 * rn(i, 41), 0.017, { n: 4, s: 1, sink: 0.6, bone: id.club, col: (t) => iron(0.3 + 0.7 * t) }); }
    out.wet = W.done(); out.gear = Gr.done();
    const Y = new Flesh(OB); for (const s of [-1, 1]) Y.add(plain(new THREE.SphereGeometry(0.0145, 8, 6)), { to: hd(s * 0.077, 0.012, 0.162), bone: id.head, uv: 1, col: (x, y, z, nx, ny, nz, o) => { o[0] = o[1] = o[2] = 1; } }); out.eye = Y.done();
    out.K = {
      bones: OB, big: 1.9, up: true, back: [0, -0.3, -0.95], at: (t, a) => skinAt(all, [0, lerp(2.3, 1.3, t), lerp(-0.1, -0.02, t)], [Math.sin(a), 0.75 * (1 - t) * (1 - t), -Math.cos(a)], 0.9),
      horns: [-1, 1].map((s) => [hd(s * 0.12, 0.13, 0.03), [s * 0.8, 0.6, 0.1], id.head]), hornL: 0.62, hornR: 0.85,
      mask: (M, col) => M.add(carve((x, y, z) => { const ax = Math.abs(x); return smax(smax(all(x, y, z) - 0.012, HY - 0.012 + 0.05 * c01(ax / 0.14) + (vn(x * 40, 3, z * 40) - 0.5) * 0.03 - y, 0.008), -hyp((ax - 0.077) * 0.75, (y - HY - 0.014) * 1.3, z - HZ - 0.19) + 0.034, 0.006); }, [-0.2, 2.42, 0.2], [0.2, 2.7, 0.52], 0.0255, 0.9), { bone: id.head, uv: 3, col: (x, y, z, nx, ny, nz, o) => { const c = col(0.4 + 0.5 * vn(x * 24, y * 24, z * 24)), cr = Math.abs(vn(x * 20 + 9, y * 20, z * 14) - 0.5) < 0.018 ? 0.45 : 1; o[0] = c[0] * cr; o[1] = c[1] * cr; o[2] = c[2] * cr; } }),
    };
    return out;
  };
  const bruteSolve = (J, inner, st) => {
    const id = OB.id, F = V(), H = V(), foot = V(), pole = V(), qk = new THREE.Quaternion(), D = [-1, 1].map((s) => [way(side(OL.H, s), side(oK, s)), way(side(oK, s), side(OL.F, s))]);
    return (R) => {
      const P = R.pos, Q = R.rot, q0 = Q[id.hips]; where(J.hips, inner, P[id.hips], q0); where(J.torso, inner, P[id.chest], Q[id.chest]); where(J.head, inner, P[id.head], Q[id.head]);
      // (the belly comes after: it hangs between the hips and the breast, and swings)
      hangOn(R, id.gut, id.chest, st.gx, st.gy, 0); Q[id.gut].slerp(q0, 0.4); P[id.gut].y += st.gz; hangOn(R, id.neck, id.chest); Q[id.neck].slerp(Q[id.head], 0.5); hangOn(R, id.jaw, id.head, st.jaw, 0, 0);
      let fw = 0, bk = 0;
      for (const i of [0, 1]) {
        const s = i ? 1 : -1, a = J.arms[i]; where(a.sh, inner, P[id['u' + i]], Q[id['u' + i]]); where(a.el, inner, P[id['l' + i]], Q[id['l' + i]]); where(a.hand, inner, P[id['h' + i]], Q[id['h' + i]]);
        where(J.L[i].kn, inner, foot, qk); foot.add(_w.set(0, -0.55, 0).applyQuaternion(qk)); const flat = flatness(Math.max(foot.y + 0.05, 0), 0.3, q0);
        H.set(s * OL.H[0], OL.H[1] - 1.25, OL.H[2]).applyQuaternion(q0).add(P[id.hips]); F.set(foot.x + s * 0.03, Math.max(foot.y + 0.05, 0) + 0.115, foot.z - 0.03);
        two(R, id['a' + i], id['b' + i], id['f' + i], H, F, q0, D[i], OL.la, OL.lb, pole.set(s * 0.3, 0, 1).applyQuaternion(q0)); toes(R, id['b' + i], id['f' + i], flat, 0.45);
        const z = _K.sub(H).applyQuaternion(qk.copy(q0).invert()).z / OL.la; if (z - 0.18 > fw) fw = z - 0.18; if (-z > bk) bk = -z;
      }
      where(J.club, inner, P[id.club], Q[id.club]); hangOn(R, id.c0, id.hips, -fw * 0.95 + st.cl, 0, 0); hangOn(R, id.c1, id.hips, bk * 0.9 + st.cl, 0, 0);
      // (the chain hangs straight down whatever the arm does, a little late)
      hangOn(R, id.n0, id.l0); Q[id.n0].setFromEuler(_e.set(st.cl * 1.4, 0, st.gy * 0.8));
    };
  };

  // ================================================================ 呪術師
  // What is left of a man under everything he has ever worn: a stoop, a long robe in torn layers, over the shoulders a collar of crow's
  // feathers; for a face the skull of a stag, one antler broken off, far back in a hood; two long hands gone black. It leans on a crooked
  // pole with a man's skull bound to its head. The cloth hangs on bones of its own, swings behind the step and is pushed out by the knees.
  const SL = { la: 0.31, lb: 0.32, ta: 0.42, tb: 0.42, S: [0.2, 1.53, -0.03], W: [0.3, 1.05, 0.05], H: [0.09, 0.9, -0.01], F: [0.1, 0.075, -0.01] };
  const sEl = twoAt(SL.S, SL.W, SL.la, SL.lb, [0.7, -0.1, -1]), sKn = twoAt(SL.H, SL.F, SL.ta, SL.tb, [0.2, 0, 1]);
  const SQ = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // (the four hangings of the robe: before, left, behind, right)
  const SB = kit((b) => {
    b('hips', [0, 0.9, 0], [0, 0.98, 0], [0, 1.06, 0], 0.2, ['chest', 'k0', 'k1', 'k2', 'k3'], 0.35);
    b('chest', [0, 1.0, 0], [0, 1.2, -0.02], [0, 1.52, -0.05], 0.25, ['hips', 'head', 'u0', 'u1'], 0.3);
    b('head', [0, 1.78, 0.03], [0, 1.74, 0.0], [0, 1.84, 0.02], 0.16, ['chest'], 0.25);
    SQ.forEach(([x, z], i) => {
      b('k' + i, [x * 0.13, 0.94, z * 0.12], [x * 0.19, 0.84, z * 0.17], [x * 0.23, 0.55, z * 0.21], 0.17, ['hips', 'k' + ((i + 1) % 4), 'k' + ((i + 3) % 4), 'e' + i], 0.45);
      b('e' + i, [x * 0.24, 0.5, z * 0.22], [x * 0.25, 0.42, z * 0.23], [x * 0.31, 0.12, z * 0.28], 0.17, ['k' + i, 'e' + ((i + 1) % 4), 'e' + ((i + 3) % 4)], 0.45);
    });
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, p = (q) => side(q, s), W = p(SL.W), m = (k) => p([0, 1, 2].map((q) => lerp(sEl[q], SL.W[q], k)));
      b('u' + i, p(SL.S), p(SL.S), p(sEl), 0.075, ['chest', 'l' + i], 0.5); b('l' + i, p(sEl), p(sEl), W, 0.05, ['u' + i, 'h' + i], 0.4); b('h' + i, W, W, [W[0], W[1] - 0.08, W[2]], 0.045, ['l' + i], 0.3); b('s' + i, m(0.45), null, null, 0);
      b('a' + i, p(SL.H), null, null, 0); b('b' + i, p(sKn), null, null, 0); b('f' + i, p(SL.F), null, null, 0);
    }
    b('staff', SL.W, null, null, 0); b('n0', [SL.W[0], SL.W[1] + 1.02, SL.W[2]], null, null, 0);
  });
  // a tapering cord or branch through the places P: R(t, i) its thickness, col(t, side)
  Flesh.prototype.rope = function (P, R, o) {
    const n = o.n || 5, m = P.length - 1, i0 = this.p.length / 3, B0 = o.bone !== undefined ? [[o.bone, 1]] : null; let u = null;
    for (let i = 0; i <= m; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(m, i + 1)], d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); u = unit(u ? mad(u, d, -(u[0] * d[0] + u[1] * d[1] + u[2] * d[2])) : Math.abs(d[1]) < 0.9 ? cross([0, 1, 0], d) : cross([1, 0, 0], d));
      const v = cross(d, u), r = R(i / m, i), w = B0 || this.weigh(P[i][0], P[i][1], P[i][2]);
      for (let k = 0; k < n; k++) { const f = (k / n) * 6.2832, c = Math.cos(f), s = Math.sin(f), q = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s], l = o.col(i / m, k / n); this.p.push(P[i][0] + q[0] * r, P[i][1] + q[1] * r, P[i][2] + q[2] * r); this.n.push(q[0], q[1], q[2]); this.c.push(lin(l[0]), lin(l[1]), lin(l[2])); this.u.push(k / n, i * 0.25); this.put(w); }
      if (i) for (let k = 0; k < n; k++) { const f = i0 + (i - 1) * n + k, g = i0 + (i - 1) * n + (k + 1) % n; this.ix.push(f, g, f + n, g, g + n, f + n); }
    }
    return this;
  };
  // cloth hung round something: at(u, v) its places, u round it (0..1), v down it; n by m; its inner side only from row `inn` on, th behind.
  // turned: `at` goes round the other way (what is mirrored)
  const drape = (at, n, m, inn, th, turned) => {
    const P = [], I = [], p = [], nn = [], tri = (a, b, c) => { if (turned) I.push(a, c, b); else I.push(a, b, c); }; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) P.push(at(i / n, j / m));
    const q = (i, j) => j * n + ((i + n) % n), N = P.map((_, k) => { const i = k % n, j = (k / n) | 0, a = P[q(i + 1, j)], b = P[q(i - 1, j)], c = P[q(i, Math.min(m, j + 1))], d = P[q(i, Math.max(0, j - 1))], x = unit(cross([c[0] - d[0], c[1] - d[1], c[2] - d[2]], [a[0] - b[0], a[1] - b[1], a[2] - b[2]])); return turned ? [-x[0], -x[1], -x[2]] : x; });
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = q(i, j), b = q(i + 1, j), c = q(i + 1, j + 1), d = q(i, j + 1); tri(a, d, b); tri(b, d, c); }
    P.forEach((v, i) => { p.push(v[0], v[1], v[2]); nn.push(N[i][0], N[i][1], N[i][2]); });
    if (inn !== undefined) { const o = P.length; P.forEach((v, i) => { const w = mad(v, N[i], -th); p.push(w[0], w[1], w[2]); nn.push(-N[i][0], -N[i][1], -N[i][2]); }); for (let j = inn; j < m; j++) for (let i = 0; i < n; i++) { const a = o + q(i, j), b = o + q(i + 1, j), c = o + q(i + 1, j + 1), d = o + q(i, j + 1); tri(a, b, d); tri(b, c, d); } }
    return { p, n: nn, ix: I };
  };
  const shamanGeo = () => {
    const S = SS(), smin = S.smin, smax = S.smax, L = SL, id = SB.id, rn = (i, k) => hsh(i, k, 419), TAU = 6.2832, Wh = L.W;
    // how far out the cloth stands at a height: the robe, the mantle over it (what the marks of the variants grow from)
    const robeR = (y) => lerp(0.145, 0.335, Math.pow(c01((1.02 - y) / 0.9), 0.85)), mantR = (y) => lerp(0.115, 0.315, Math.pow(c01((1.63 - y) / 0.4), 0.62));
    // the cloth's colours. fold: how deep in a fold (0 on its ridge)
    const linen = (x, y, z, o, fold, edge, dye) => {
      const p = fbm(x * 7 + 3, y * 5, z * 7), q = vn(x * 34, y * 34, z * 34), v = (0.62 + 0.62 * p) * (0.88 + 0.24 * q) * (1 - 0.6 * fold), D = dye || [1, 0.97, 0.97]; o[0] = v * D[0]; o[1] = v * D[1]; o[2] = v * D[2];
      mix3(o, 0.34, 0.27, 0.2, c01((fbm(x * 5 + 40, y * 5, z * 5) - 0.55) * 8) * 0.6); mix3(o, 1.25, 1.2, 1.1, c01((fbm(x * 9 + 80, y * 3, z * 9) - 0.6) * 8) * 0.3); mix3(o, 0.3, 0.24, 0.17, c01((0.62 - y) / 0.5) * (0.4 + 0.6 * p)); if (edge) { const k = 1 - 0.35 * edge; o[0] *= k; o[1] *= k; o[2] *= k; }
    };
    const LY = [], Fl = new Flesh(SB), TRUNK = [0, 9], ARM = [9, 0];
    // a layer of it: from y0 down, len(u) how far each strand comes, n folds dp deep, rad how far out
    const layer = (y0, l0, len, n, dp, rad, cols, rows, inn, seed, dye, own) => {
      const fold = (a, v) => 0.5 + 0.5 * Math.sin(a * n + 1.7 * Math.sin(a * 2 + seed) + 0.8 * Math.sin(v * 3 + seed)), vb = (rows - 1) / rows, l1 = l0 * 0.72;
      const on = (y, a, v) => { const r = rad(y, a) - dp * (0.25 + 0.75 * v) * fold(a, v) + (vn(Math.sin(a) * 1.6 + seed, v * 3, Math.cos(a) * 1.6) - 0.5) * 0.045 * v; return [Math.sin(a) * r, y, (Math.cos(a) * r) / 1.14 - 0.02]; };
      LY.unshift((y, a) => (y <= y0 && y >= y0 - l1 ? on(y, a, ((y0 - y) / l1) * vb) : null)); const at = (u, v) => on(y0 - (v <= vb ? l1 * (v / vb) : lerp(l1, Math.max(l1 + 0.01, len(u)), (v - vb) / (1 - vb))), u * TAU, v);
      Fl.add(drape(at, cols, rows, inn, 0.006), { uv: 3.2, up: () => true, own, col: (x, y, z, nx, ny, nz, c) => { const a = Math.atan2(x, (z + 0.02) * 1.14), v = c01((y0 - y) / l0); linen(x, y, z, c, fold(a, v) * (0.35 + 0.65 * v), c01(v * 4 - 2.6), dye); if (nx * x + nz * (z + 0.02) < 0) { c[0] *= 0.3; c[1] *= 0.28; c[2] *= 0.28; } } });
    };
    const torn = (l, d, k, seed) => (u) => { const i = Math.floor(u * k + 0.001), t = u * k - i; return l - d * rn(t < 0.5 ? i : (i + 1) % k, seed) - (rn(i, seed + 3) > 0.72 ? d * 0.9 : 0) - d * 0.4 * Math.abs(Math.sin(u * k * 4.712)); };
    layer(0.66, 0.54, torn(0.6, 0.15, 17, 3), 9, 0.052, (y) => robeR(y), 38, 4, 1, 2, [1.14, 1.02, 0.9], TRUNK);
    layer(1.05, 0.62, torn(0.7, 0.24, 11, 7), 7, 0.04, (y) => robeR(y) + 0.028, 34, 5, 3, 5, [0.86, 0.85, 0.9], TRUNK);
    layer(1.65, 0.46, torn(0.62, 0.26, 10, 11), 8, 0.042, (y, a) => mantR(y) + 0.012 + 0.035 * Math.abs(Math.sin(a)), 34, 6, 4, 9, [0.72, 0.64, 0.6]);
    // (under the mantle, the wrapped trunk)
    const core = (x, y, z) => { const ax = Math.abs(x); let d = S.cone(ax, y, z, 0, 1.02, 0, 0, 1.38, -0.03, 0.135, 0.165); d = smin(d, S.cap(ax, y, z, 0, 1.55, -0.05, 0.17, 1.52, -0.03, 0.085), 0.08); return d + 0.008 * Math.sin(y * 95 + Math.atan2(x, z) * 2); };
    Fl.add(carve(core, [-0.27, 1.0, -0.24], [0.27, 1.4, 0.2], 0.042, 0.88), { uv: 3.2, own: TRUNK, col: (x, y, z, nx, ny, nz, c) => linen(x, y, z, c, 0.4, 0) });
    // the hood: a hollow, its edge hanging over the brow, its point fallen back
    const inside = (ax, y, z) => S.ell(ax, y, z, 0, 0.0, 0.03, 0.12, 0.15, 0.172), pleat = (ax, y, z) => Math.sin(Math.atan2(y - 0.02, z + 0.02) * 11 + ax * 22);
    const hood = (x, y0, z0) => {
      const y = y0 - 1.78, z = z0 - 0.03, ax = Math.abs(x); let d = S.ell(ax, y, z, 0, 0.02, 0.0, 0.151, 0.177, 0.192); d = smin(d, S.cone(ax, y, z, 0, 0.1, -0.1, 0.015, 0.0, -0.27, 0.1, 0.03), 0.07); d = smin(d, S.ell(ax, y, z, 0, -0.17, -0.04, 0.16, 0.1, 0.145), 0.06);
      d += 0.007 * pleat(ax, y, z) * c01((0.12 - z) / 0.1);
      const front = 0.075 + 0.045 * c01((y + 0.02) / 0.16) - 0.05 * c01(-y / 0.2);
      return smax(smax(d, -inside(ax, y, z), 0.012), z - front + 0.014 * Math.sin(y * 60), 0.012);
    };
    Fl.add(carve(hood, [-0.2, 1.5, -0.33], [0.2, 2.03, 0.2], 0.0255, 0.89), { uv: 3.6, bone: id.head, col: (x, y0, z0, nx, ny, nz, c) => { const y = y0 - 1.78, z = z0 - 0.03, ax = Math.abs(x); linen(x, y0, z0, c, 0.12 + 0.3 * (0.5 + 0.5 * pleat(ax, y, z)) * c01((0.12 - z) / 0.1), 0); if (inside(ax, y, z) < 0.012 && nx * x + ny * y + nz * (z - 0.01) < 0.02) { c[0] *= 0.16; c[1] *= 0.15; c[2] *= 0.15; } } });
    // the sleeves: from the shoulder, wide at the mouth, the lower lip of it hanging
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, A = side(L.S, s), E = side(sEl, s), Wr = side(L.W, s), mid = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], C = (t) => (t < 0.5 ? mid(A, E, t * 2) : mid(E, Wr, (t * 2 - 1) * 0.82));
      const at = (u, v) => { const a = u * TAU, c = C(v), bk = 0.5 - 0.5 * Math.cos(a), r = lerp(0.082, 0.1, v) * (1 + 0.14 * Math.sin(a * 5 + v * 4 + i)) + 0.03 * Math.max(0, v - 0.6), h = Math.max(0, v - 0.45) * bk * bk * (0.34 + (v > 0.95 ? 0.26 : 0.06) * rn(Math.floor(u * 20 + 0.01), 21 + i)); return [c[0] + Math.sin(a) * r * s, c[1] - h, c[2] + Math.cos(a) * r - 0.04 * bk * v]; };
      const i0 = Fl.p.length / 3; Fl.add(drape(at, 20, 8, 4, 0.005, s < 0), { uv: 3.4, up: () => true, own: ARM, col: (x, y, z, nx, ny, nz, c) => { linen(x, y, z, c, 0.25, 0); const k = seg(x, y, z, A, E), q = seg(x, y, z, E, Wr), t = SEG.t; if (q < k && nx * (x - lerp(E[0], Wr[0], t)) + nz * (z - lerp(E[2], Wr[2], t)) < 0) { c[0] *= 0.3; c[1] *= 0.28; c[2] *= 0.28; } } });
      // (what hangs of its mouth goes down, whichever way the arm is held)
      for (let k = i0; k < Fl.p.length / 3; k++) { const h = c01((E[1] - 0.02 - Fl.p[k * 3 + 1]) / 0.22) * c01((Wr[2] - 0.0 - Fl.p[k * 3 + 2]) / 0.1) * 0.85; if (h < 0.02) continue; const o = k * 4, w3 = Fl.sw[o + 3]; Fl.sw[o] += w3; for (let q = 0; q < 3; q++) Fl.sw[o + q] *= 1 - h; Fl.si[o + 3] = id['s' + i]; Fl.sw[o + 3] = h; }
    }
    // the feathers: three rows round the shoulders, the quills under the hood
    let k = 0; for (const [y, n, l, w] of [[1.37, 27, 0.2, 0.026], [1.47, 25, 0.19, 0.025], [1.56, 22, 0.17, 0.022]]) for (let i = 0; i < n; i++) {
      k++; const a = ((i + 0.6 * rn(k, 1)) / n) * TAU, r = mantR(y) + 0.018 + 0.035 * Math.abs(Math.sin(a)), p = [Math.sin(a) * r, y + 0.02 * rn(k, 2), (Math.cos(a) * r) / 1.14 - 0.02], nn = unit([Math.sin(a), 0.55, Math.cos(a)]); if (Math.cos(a) > 0.9 && y > 1.55) continue;
      Fl.lock(p, nn, lay(nn, [(rn(k, 3) - 0.5) * 0.7, -1, (rn(k, 4) - 0.5) * 0.5], 0.1 + 0.22 * rn(k, 5)), l * (0.75 + 0.5 * rn(k, 6)), w * (0.8 + 0.4 * rn(k, 7)), 0.05, [0.4, 0.36, 0.36], rn(k, 8) > 0.86 ? [0.85, 0.8, 0.74] : [0.5, 0.49, 0.56], { twist: (rn(k, 9) - 0.5) * 0.5, flat: true });
    }
    const out = { hide: (Fl.gain = 0.76, Fl).done() };

    // skin, wood, cord: the hands, the shins and feet under the hem, the pole, the rope about the waist
    const Gr = new Flesh(SB);
    const skin = (f, s) => (x, y, z, nx, ny, nz, c) => { const p = fbm(x * 22, y * 22, z * 22), q = vn(x * 90, y * 90, z * 90), v = (0.4 + 0.5 * p) * (0.8 + 0.4 * q) * ao(f, x, y, z, nx, ny, nz, s); c[0] = v; c[1] = v * 0.86; c[2] = v * 0.78; };
    const FC = [[[-0.012, -0.05, 0.016], [-0.02, -0.095, 0.026], [-0.016, -0.14, 0.014]], [[0.0, -0.055, 0.006], [0.002, -0.106, 0.014], [0.004, -0.157, -0.002]], [[0.012, -0.052, -0.006], [0.018, -0.098, 0.0], [0.018, -0.143, -0.014]], [[-0.008, -0.005, 0.02], [-0.022, -0.035, 0.044], [-0.026, -0.072, 0.052]]];
    const GRIP = [-0.03, -0.01, 0.01, 0.03].map((y) => [[0.03, y * 0.9, 0.018], [0.012, y, 0.037], [-0.02, y, 0.031], [-0.03, y, 0.004]]);
    const arm = (x, y, z) => { const ax = Math.abs(x), t = 0.35; return smin(S.cone(ax, y, z, sEl[0], sEl[1], sEl[2], Wh[0], Wh[1] + 0.02, Wh[2] - 0.004, 0.028, 0.0165), S.ell(ax, y, z, lerp(sEl[0], Wh[0], t), lerp(sEl[1], Wh[1], t), lerp(sEl[2], Wh[2], t), 0.026, 0.07, 0.027), 0.02); };
    const hand = (x, y, z) => {
      const u = Math.abs(x) - Wh[0], v = y - Wh[1], w = z - Wh[2]; let d;
      if (x > 0) { d = S.ell(u, v, w, 0.03, 0.002, -0.002, 0.0135, 0.043, 0.027); for (const f of GRIP) d = smin(d, S.chain(u, v, w, f, 0.0098, 0.0088, 0.004), 0.004); d = smin(d, S.chain(u, v, w, [[0.026, 0.038, -0.012], [0.002, 0.046, -0.03], [-0.026, 0.044, -0.018]], 0.0105, 0.0088, 0.005), 0.007); d = smin(d, S.cap(u, v, w, 0.024, 0.04, -0.005, 0.0, 0.075, -0.01, 0.014), 0.015); } else { d = S.ell(u, v, w, 0, -0.028, 0.004, 0.0215, 0.037, 0.0135); for (const f of FC) d = smin(d, S.chain(u, v, w, f, 0.0095, 0.0088, 0.0055), 0.006); }
      return smin(d, arm(x, y, z), 0.014);
    };
    const legF = (x, y, z) => { const F = L.F, K = sKn, ax = Math.abs(x), u = ax - F[0], w = z - F[2]; let d = S.cone(ax, y, z, K[0], K[1], K[2], F[0], F[1], F[2], 0.04, 0.0225); if (y < 0.14) { let e = S.ell(u, y, w, 0, 0.03, 0.05, 0.034, 0.028, 0.085); for (let t = 0; t < 4; t++) e = smin(e, S.cap(u, y, w, -0.022 + t * 0.016, 0.018, 0.105, -0.026 + t * 0.019, 0.011, 0.148 - t * 0.008, 0.0105), 0.006); d = smin(d, e, 0.02); } return d; };
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, bx = (f, a, b, c, fl, o) => Gr.add(carve(f, [s < 0 ? -b[0] : a[0], a[1], a[2]], [s < 0 ? -a[0] : b[0], b[1], b[2]], c, fl), o);
      bx(hand, [0.22, 0.85, -0.03], [0.38, 1.14, 0.14], 0.0125, 0.88, { uv: 8, col: skin(hand, 0.012), own: ARM }); bx(arm, [0.2, 1.11, -0.2], [0.42, 1.32, 0.12], 0.022, 0.86, { uv: 8, col: skin(arm, 0.02), own: ARM, up: () => true });
      bx(legF, [0.03, 0.09, -0.08], [0.17, 0.44, 0.12], 0.022, 0.88, { uv: 7, col: skin(legF, 0.02), bone: id['b' + i], up: () => true }); bx(legF, [0.03, -0.01, -0.07], [0.18, 0.115, 0.17], 0.0155, 0.86, { uv: 7, col: skin(legF, 0.015), bone: id['f' + i] });
    }
    // (the pole: a branch, bent twice, polished where it is held)
    const sp = (x, y, z) => [Wh[0] + x, Wh[1] + y, Wh[2] + z], pole = [[0.0, -1.0, 0.0], [0.012, -0.72, 0.006], [-0.006, -0.42, -0.004], [0.004, -0.15, 0.0], [0, 0.06, 0], [0.004, 0.3, 0.006], [0.03, 0.52, -0.004], [0.012, 0.76, 0.0], [0.034, 0.98, 0.0], [0.045, 1.17, 0.0]];
    const bark = (t, a) => { const q = 0.6 + 0.8 * rn(Math.round(t * 40), Math.round(a * 6)), h = c01(1 - Math.abs(t - 0.45) / 0.1); return [(0.66 + 0.14 * h) * q, (0.58 + 0.12 * h) * q, 0.48 * q]; };
    Gr.rope(pole.map((p) => sp(p[0], p[1], p[2])), (t, i) => (0.021 + (i % 3 === 1 ? 0.006 : 0)) * (0.85 + 0.3 * rn(i, 51)), { n: 7, bone: id.staff, col: bark });
    for (const [a, b] of [[[0.03, 0.52, 0], [0.1, 0.62, 0.03]], [[0.012, 0.78, 0], [-0.06, 0.88, -0.03]], [[0.034, 0.98, 0], [0.11, 1.1, 0.0]], [[0.03, 0.96, 0], [-0.03, 1.1, -0.02]]]) Gr.rope([sp(a[0], a[1], a[2]), sp(lerp(a[0], b[0], 0.55), lerp(a[1], b[1], 0.4), lerp(a[2], b[2], 0.5)), sp(b[0], b[1], b[2])], (t) => 0.014 * (1 - 0.75 * t), { n: 5, bone: id.staff, col: bark });
    const cord = (t) => { const v = Math.round(t * 60) % 2 ? 0.65 : 0.4; return [v, v * 0.86, v * 0.66]; }, ring = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i));
    Gr.rope(ring(24, (i) => sp(0.038 + Math.cos(i * 1.1) * 0.03, 1.02 + i * 0.0048, Math.sin(i * 1.1) * 0.03)), () => 0.0062, { n: 4, bone: id.staff, col: cord });
    Gr.rope(ring(22, (i) => { const a = (i / 22) * TAU, r = robeR(1.0) + 0.035 + 0.006 * Math.sin(a * 5); return [Math.sin(a) * r, 1.0 - 0.045 * Math.cos(a) + 0.01 * Math.sin(a * 3), (Math.cos(a) * r) / 1.14 - 0.02]; }), () => 0.0145, { n: 4, bone: id.hips, col: cord });
    Gr.rope([[0.03, 0.955, 0.17], [0.045, 0.85, 0.215], [0.04, 0.7, 0.235], [0.055, 0.55, 0.25]], (t) => 0.012 * (1 - 0.3 * t), { n: 5, bone: id.k0, col: cord });
    out.gear = Gr.done();

    // bone: the stag's skull, its antlers, the man's skull on the pole, nails, and what is strung on the cords
    const W = new Flesh(SB), HY = 1.78, HZ = 0.03;
    const bn = (f, s, dk) => (x, y, z, nx, ny, nz, c) => { const p = fbm(x * 24, y * 24, z * 24), q = vn(x * 95, y * 60, z * 95), a = ao(f, x, y, z, nx, ny, nz, s), v = (0.78 + 0.4 * p) * (0.88 + 0.2 * q) * (0.12 + 0.88 * a) * a, cr = Math.abs(vn(x * 26 + 9, y * 18, z * 26) - 0.5); c[0] = v * 0.94; c[1] = v * 0.84; c[2] = v * 0.65; if (cr < 0.022) mix3(c, 0.16, 0.11, 0.08, (1 - cr / 0.022) * 0.75); dk(x, y, z, c); };
    const stag = (x, y0, z0) => {
      const y = y0 - HY, z = z0 - HZ, ax = Math.abs(x); let d = S.ell(ax, y, z, 0, 0.055, 0.055, 0.074, 0.068, 0.095);
      d = smin(d, S.cone(ax, y, z, 0, 0.01, 0.125, 0, -0.13, 0.205, 0.05, 0.0285), 0.035); d = smin(d, S.ell(ax, y, z, 0, -0.158, 0.222, 0.034, 0.026, 0.024), 0.018);
      // (the rims of the eyes stand out; a bar of bone under each; the long hollows beside the nose)
      d = smin(d, S.ell(ax, y, z, 0.064, 0.038, 0.112, 0.037, 0.037, 0.037), 0.016); d = smin(d, S.chain(ax, y, z, [[0.074, 0.012, 0.085], [0.066, -0.035, 0.135], [0.034, -0.085, 0.175]], 0.0125, 0.0115, 0.005), 0.012);
      d = smax(d, -S.ell(ax, y, z, 0.083, 0.036, 0.13, 0.03, 0.0255, 0.032), 0.006); d = smax(d, -S.ell(ax, y, z, 0.042, -0.065, 0.17, 0.012, 0.045, 0.026), 0.01);
      d = smax(d, -S.ell(ax, y, z, 0.0, -0.118, 0.247, 0.0165, 0.044, 0.03), 0.006); return smin(d, S.cone(ax, y, z, 0, 0.0, 0.17, 0, -0.095, 0.222, 0.015, 0.006), 0.008);
    };
    W.add(carve(stag, [-0.12, HY - 0.2, HZ - 0.03], [0.12, HY + 0.15, HZ + 0.27], 0.0132, 0.91), { uv: 6, bone: id.head, col: bn(stag, 0.018, (x, y, z, c) => { mix3(c, 0.07, 0.05, 0.045, c01((0.029 - hyp(Math.abs(x) - 0.078, y - HY - 0.036, z - HZ - 0.115)) / 0.01)); mix3(c, 0.08, 0.055, 0.05, c01((0.03 - hyp(x, (y - HY + 0.118) * 0.6, z - HZ - 0.225)) / 0.012) * 0.9); mix3(c, 0.3, 0.1, 0.07, c01((y - HY - 0.05) / 0.03) * c01((vn(x * 40, y * 26, z * 40) - 0.45) * 5) * 0.6); }) });
    const hp = (x, y, z) => [x, HY + y, HZ + z], horn = (t, a) => { const v = 0.26 + 0.42 * t + 0.1 * rn(Math.round(t * 30), Math.round(a * 5)); return [v, v * 0.84, v * 0.64]; };
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) W.spike(hp(s * (0.036 - 0.0012 * i), -0.052 - i * 0.0155, 0.128 + i * 0.0125), [0, -1, -0.35], 0.017, 0.0068, { n: 4, s: 1, cut: 0.6, bone: id.head, sink: 0.8, col: (t) => [0.62 - 0.2 * t, 0.52 - 0.2 * t, 0.36 - 0.16 * t] });
      const B = [[0.045, 0.1, 0.045], [0.075, 0.165, 0.01], [0.125, 0.235, -0.035], [0.18, 0.31, -0.05], [0.205, 0.39, -0.03], [0.19, 0.465, 0.005]], n = s > 0 ? 3 : 6, P = B.slice(0, n).map((p) => hp(p[0] * s, p[1], p[2]));
      W.rope(P, (t, i) => 0.0175 - 0.0024 * i, { n: 6, bone: id.head, col: horn }); if (s > 0) W.spike(P[2], [B[2][0] - B[1][0], B[2][1] - B[1][1], B[2][2] - B[1][2]], 0.028, 0.0125, { n: 6, s: 1, cut: 0.4, bone: id.head, col: (t) => [0.4 + 0.35 * t, 0.33 + 0.3 * t, 0.24 + 0.2 * t] });
      for (const [i, d, l] of [[1, [0.1, 0.45, 1], 0.11], [3, [0.25, 0.7, 0.85], 0.13], [4, [0.8, 0.8, -0.3], 0.1], [5, [-0.35, 0.9, 0.35], 0.09]]) if (i < n) W.spike(P[i], [d[0] * s, d[1], d[2]], l, 0.0095, { n: 5, s: 3, pow: 0.75, curl: [0, 0.22, -0.06], bone: id.head, col: horn });
    }
    // (the skull on the pole: it looks the way he looks, its jaw gone)
    const SK = [0.045, 1.235, 0.01], man = (x0, y0, z0) => { const x = x0 - Wh[0] - SK[0], y = y0 - Wh[1] - SK[1], z = z0 - Wh[2] - SK[2], ax = Math.abs(x); let d = S.ell(ax, y, z, 0, 0.035, -0.015, 0.062, 0.062, 0.078); d = smin(d, S.ell(ax, y, z, 0, -0.022, 0.035, 0.043, 0.045, 0.035), 0.02); d = smin(d, S.cap(ax, y, z, 0.012, 0.022, 0.062, 0.045, 0.018, 0.042, 0.0095), 0.01); d = smin(d, S.cap(ax, y, z, 0.03, -0.018, 0.055, 0.056, -0.012, 0.01, 0.0095), 0.01); d = smin(d, S.ell(ax, y, z, 0, -0.058, 0.043, 0.026, 0.014, 0.025), 0.01); d = smax(d, -S.ell(ax, y, z, 0.0245, 0.003, 0.068, 0.0155, 0.0145, 0.028), 0.005); return smax(d, -S.ell(ax, y, z, 0, -0.026, 0.075, 0.0075, 0.0135, 0.018), 0.004); };
    W.add(carve(man, [Wh[0] - 0.035, Wh[1] + 1.14, Wh[2] - 0.11], [Wh[0] + 0.125, Wh[1] + 1.35, Wh[2] + 0.11], 0.0122, 0.92), { uv: 7, bone: id.staff, col: bn(man, 0.014, (x, y, z, c) => { const u = Math.abs(x - Wh[0] - SK[0]) - 0.0245, v = y - Wh[1] - SK[1] - 0.003; if (z - Wh[2] - SK[2] > 0.02) mix3(c, 0.08, 0.05, 0.04, c01((0.019 - hyp(u, v, 0)) / 0.007) * 0.92); }) });
    for (let i = 0; i < 6; i++) { const q = i - 2.5; W.spike([Wh[0] + SK[0] + q * 0.0078, Wh[1] + SK[1] - 0.066, Wh[2] + SK[2] + 0.064 - 0.0014 * q * q], [0, -1, 0], 0.0135, 0.0042, { n: 4, s: 1, cut: 0.7, bone: id.staff, col: () => [0.62, 0.53, 0.38] }); }
    // (strung on cords: finger bones and birds' skulls, under the man's and at the belt)
    const string = (p, l, bone, seed) => {
      W.rope([p, [p[0], p[1] - l, p[2]]], () => 0.0026, { n: 3, bone, col: () => [0.2, 0.16, 0.12] }); const e = [p[0], p[1] - l, p[2]], d = [rn(seed, 1) * 0.3 - 0.15, -1, rn(seed, 2) * 0.3 - 0.15], bc = () => [0.66, 0.57, 0.42];
      if (seed % 3) W.rope([e, mad(e, d, 0.012), mad(e, d, 0.045), mad(e, d, 0.056)], (t, i) => (i === 0 || i === 3 ? 0.0085 : 0.0055), { n: 5, bone, col: bc }); else { W.rope([mad(e, d, -0.004), mad(e, d, 0.006), mad(e, d, 0.022), mad(e, d, 0.034)], (t, i) => [0.006, 0.0165, 0.018, 0.008][i], { n: 6, bone, col: bc }); W.spike(mad(e, d, 0.022), [0, -0.75, 0.7], 0.055, 0.0095, { n: 4, s: 2, bone, col: (t) => [0.62 - 0.3 * t, 0.53 - 0.3 * t, 0.38 - 0.24 * t] }); }
    };
    for (const [x, z, l, q] of [[0.1, 0.03, 0.1, 3], [-0.035, -0.02, 0.13, 4], [0.075, -0.05, 0.16, 5], [-0.02, 0.055, 0.17, 7]]) string([Wh[0] + x, Wh[1] + 1.05, Wh[2] + z], l, id.n0, q);
    for (let i = 0; i < 5; i++) { const a = -0.75 + i * 0.27, r = robeR(1.0) + 0.052; string([Math.sin(a) * r, 0.955, (Math.cos(a) * r) / 1.14 - 0.02], 0.05 + 0.06 * rn(i, 61), id.k0, i * 2 + 1); }
    for (const f of FC) W.spike([-(Wh[0] + f[2][0]), Wh[1] + f[2][1], Wh[2] + f[2][2]], [-(f[2][0] - f[1][0]), f[2][1] - f[1][1], f[2][2] - f[1][2]], 0.045, 0.0062, { n: 5, s: 2, curl: [0, 0, 0.2], bone: id.h0, col: (t) => [0.2 + 0.25 * t, 0.16 + 0.22 * t, 0.12 + 0.17 * t] });
    out.wet = W.done();
    const Y = new Flesh(SB), one = (x, y, z, nx, ny, nz, o) => { o[0] = o[1] = o[2] = 1; }; for (const s of [-1, 1]) { Y.add(plain(new THREE.SphereGeometry(0.0088, 8, 6)), { to: hp(s * 0.067, 0.034, 0.112), bone: id.head, uv: 1, col: one }); Y.add(plain(new THREE.SphereGeometry(0.0078, 6, 5)), { to: [Wh[0] + SK[0] + s * 0.0245, Wh[1] + SK[1] + 0.003, Wh[2] + SK[2] + 0.044], bone: id.staff, uv: 1, col: one, soft: 0.3 }); } out.eye = Y.done();
    out.K = {
      bones: SB, big: 0.95, up: true, back: [0, -0.55, -0.83], // (on whichever layer of the cloth is the outer one there)
      at: (t, a) => { const y = lerp(1.6, 0.32, t); for (const f of LY) { const p = f(y, Math.PI - a); if (p) return [p, unit([Math.sin(a), y > 1.2 ? 0.5 : 0.2, -Math.cos(a)])]; } return skinAt(core, [0, y, -0.02], [Math.sin(a), 0.05, -Math.cos(a)], 0.5); }, horns: [-1, 1].map((s) => [hp(s * 0.12, 0.06, -0.01), [s, 0.35, -0.3], id.head]), hornL: 0.75, hornR: 1.0,
    };
    return out;
  };
  const shamanSolve = (J, inner, st) => {
    const id = SB.id, hips = J.torso.parent, F = V(), H = V(), pole = V(), qk = new THREE.Quaternion(), qh = new THREE.Quaternion(), DA = [-1, 1].map((s) => [way(side(SL.S, s), side(sEl, s)), way(side(sEl, s), side(SL.W, s))]), DL = [-1, 1].map((s) => [way(side(SL.H, s), side(sKn, s)), way(side(sKn, s), side(SL.F, s))]);
    return (R) => {
      const P = R.pos, Q = R.rot, q0 = Q[id.hips]; where(hips, inner, P[id.hips], q0); where(J.torso, inner, P[id.chest], Q[id.chest]); where(J.head, inner, P[id.head], Q[id.head]); const up = sm((_up.set(0, 1, 0).applyQuaternion(q0).y - 0.35) / 0.4), bob = (P[id.hips].y - 0.9) * up;
      let fw = 0, bk = 0;
      for (const i of [0, 1]) {
        const s = i ? 1 : -1, p = st.w + i * Math.PI, z = Math.sin(p) * 0.19 * st.mv, y = Math.max(0, Math.cos(p)) * 0.07 * st.mv; if (-z > bk) bk = -z;
        H.set(s * SL.H[0], 0, SL.H[2]).applyQuaternion(q0).add(P[id.hips]); F.set(s * SL.F[0], SL.F[1] - 0.9 + y - bob, SL.F[2] + z).applyQuaternion(q0).add(P[id.hips]);
        two(R, id['a' + i], id['b' + i], id['f' + i], H, F, q0, DL[i], SL.ta, SL.tb, pole.set(s * 0.2, 0, 1).applyQuaternion(q0)); Q[id['f' + i]].copy(q0).multiply(_q.setFromEuler(_e.set(-0.3 * Math.sin(p) * st.mv + y * 4, 0, 0))); const kz = (_K.sub(H).applyQuaternion(qk.copy(q0).invert()).z - 0.09) / 0.32; if (kz > fw) fw = kz;
        // (the arm: the joint of the old one says only where the hand is)
        where(J.arms[i].sh, inner, H, qk); where(J.arms[i].hand, inner, F, qh); H.set(s * SL.S[0], SL.S[1] - 1.0, SL.S[2]).applyQuaternion(Q[id.chest]).add(P[id.chest]);
        const h = id['h' + i], l = id['l' + i]; two(R, id['u' + i], l, h, H, F, Q[id.chest], DA[i], SL.la, SL.lb, pole.set(s * 0.7, -0.1, -1).applyQuaternion(qk)); hangOn(R, id['s' + i], l); Q[id['s' + i]].slerp(q0, 0.62);
        if (!i) { Q[h].copy(Q[l]).slerp(qh, 0.4); continue; }
        where(J.staff, inner, P[id.staff], Q[id.staff]); P[id.staff].sub(F).add(P[h]); Q[h].copy(Q[id.staff]);
      }
      hangOn(R, id.n0, id.staff); Q[id.n0].setFromEuler(_e.set(st.sx * 1.5, 0, st.sz * 1.5));
      // the robe: pushed out before and behind by the stride, swinging after it; its lower half a little later
      const f = fw * 1.1, b = bk * 1.7;
      hangOn(R, id.k0, id.hips, -Math.max(f, -st.sx * 0.4) + st.sx * 0.4, 0, st.sz * 0.6); hangOn(R, id.k2, id.hips, b + st.sx, 0, st.sz * 0.6); hangOn(R, id.k1, id.hips, st.sx * 0.6 - f * 0.4, 0, st.sz + 0.02); hangOn(R, id.k3, id.hips, st.sx * 0.6 - f * 0.4, 0, st.sz - 0.02);
      hangOn(R, id.e0, id.k0, f * 0.45 + st.lx, 0, st.lz); hangOn(R, id.e2, id.k2, -b * 0.25 + st.lx, 0, st.lz); hangOn(R, id.e1, id.k1, st.lx, 0, st.lz); hangOn(R, id.e3, id.k3, st.lx, 0, st.lz);
    };
  };

  // ================================================================ 溺れ人
  // A man weeks under the water: the belly blown up tight, the breast hanging, the face puffed and gone soft, one eye eaten out; the skin
  // white where the water has bleached it, green and purple where the blood has settled, dark veins through it; wet hair down over the
  // face, weed out of the rent in his side, barnacles on the shoulders; about one ankle the iron that kept him down. The arms are cut held
  // out before him, half way to where he always has them, so that the skin of the shoulder is never drawn far.
  const DL = { T: 0.75, S: [0.3, 1.57, 0], H: [0.1, 0.86, 0], F: [0.12, 0.075, 0], ta: 0.4, tb: 0.4 };
  const dArm = (k) => [DL.S[0], DL.S[1] - Math.cos(DL.T) * k, DL.S[2] + Math.sin(DL.T) * k], dEl = dArm(0.3), dHa = dArm(0.6), dK = twoAt(DL.H, DL.F, DL.ta, DL.tb, [0.15, 0, 1]);
  const DB = kit((b) => {
    b('hips', [0, 0.89, 0], [0, 0.84, -0.01], [0, 0.95, 0.01], 0.19, ['gut', 'a0', 'a1'], 0.4);
    b('gut', [0, 1.0, 0.0], [0, 1.03, 0.07], [0, 1.16, 0.07], 0.2, ['hips', 'chest'], 0.45);
    b('chest', [0, 0.97, 0], [0, 1.27, 0], [0, 1.5, -0.03], 0.2, ['gut', 'neck', 'u0', 'u1'], 0.35);
    b('neck', [0, 1.55, 0.02], [0, 1.6, 0.04], [0, 1.7, 0.08], 0.085, ['chest', 'head'], 0.35);
    b('head', [0, 1.73, 0.1125], [0, 1.8, 0.12], [0, 1.9, 0.11], 0.11, ['neck'], 0.25);
    b('jaw', [0, 1.8, 0.09], null, null, 0);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, p = (q) => side(q, s), F = p(DL.F);
      b('u' + i, p(DL.S), p(DL.S), p(dEl), 0.07, ['chest', 'l' + i], 0.5); b('l' + i, p(dEl), p(dEl), p(dHa), 0.052, ['u' + i, 'h' + i], 0.4); b('h' + i, p(dHa), p(dHa), p(dArm(0.66)), 0.045, ['l' + i], 0.3);
      b('a' + i, p(DL.H), p(DL.H), p(dK), 0.1, ['hips', 'b' + i], 0.4); b('b' + i, p(dK), p(dK), F, 0.065, ['a' + i, 'f' + i], 0.35); b('f' + i, F, F, [F[0], 0.03, 0.1], 0.05, ['b' + i], 0.3);
    }
    [[0, 0.09], [-0.09, 0], [0, -0.09], [0.09, 0]].forEach(([x, z], i) => b('w' + i, [x, 1.9, 0.1 + z], null, null, 0));
    b('g0', [0, 1.58, 0.1], null, null, 0); b('g1', [0, 1.55, -0.14], null, null, 0); b('g2', [-0.2, 1.2, 0.2], null, null, 0); b('c0', [0, 0.95, 0.15], null, null, 0); b('c1', [0, 0.95, -0.12], null, null, 0); b('n0', [-0.12, 0.13, -0.06], null, null, 0);
  });
  // a band - weed, a strip of wet skin - along the places P, across it the way X, w(t) its half breadth; both its sides
  Flesh.prototype.band = function (P, X, w, o) {
    const m = P.length - 1; for (const sd of [1, -1]) {
      const i0 = this.p.length / 3;
      for (let i = 0; i <= m; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(m, i + 1)], d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), x = unit(mad(X, d, -(X[0] * d[0] + X[1] * d[1] + X[2] * d[2]))), n = cross(x, d), r = w(i / m), W = o.bone !== undefined ? [[o.bone, 1]] : this.weigh(P[i][0], P[i][1], P[i][2]);
        for (const e of [-1, 0, 1]) { const q = mad(mad(P[i], x, e * r), n, (e ? 0 : r * 0.35) + sd * 0.001), c = o.col(i / m, e), k = sd * (e ? 0.8 : 1); this.p.push(q[0], q[1], q[2]); this.n.push(n[0] * k + x[0] * e * 0.5, n[1] * k + x[1] * e * 0.5, n[2] * k + x[2] * e * 0.5); this.c.push(lin(c[0]), lin(c[1]), lin(c[2])); this.u.push(e * r * 6, (i / m) * 1.5); this.put(W); }
        if (i) for (let j = 0; j < 2; j++) { const f = i0 + (i - 1) * 3 + j; if (sd < 0) this.ix.push(f, f + 3, f + 1, f + 1, f + 3, f + 4); else this.ix.push(f, f + 1, f + 3, f + 1, f + 4, f + 3); }
      }
    }
    return this;
  };
  const drownedGeo = () => {
    const S = SS(), smin = S.smin, smax = S.smax, id = DB.id, L = DL, rn = (i, k) => hsh(i, k, 733), TAU = 6.2832;
    const whole = (x, y, z) => {
      const ax = Math.abs(x); let d = S.ell(ax, y, z, 0, 1.055, 0.105, 0.288, 0.238, 0.272);
      d = smin(d, S.ell(ax, y, z, 0, 0.945, 0.03, 0.225, 0.13, 0.17), 0.06); d = smin(d, S.ell(ax, y, z, 0, 1.19, 0.075, 0.262, 0.2, 0.232), 0.07); d = smin(d, S.ell(ax, y, z, 0, 1.36, 0.0, 0.235, 0.2, 0.165), 0.07); d = smin(d, S.ell(ax, y, z, 0.105, 1.33, 0.125, 0.09, 0.085, 0.06), 0.03);
      d = smin(d, S.cone(ax, y, z, 0.04, 1.545, -0.02, 0.27, 1.56, 0.0, 0.09, 0.076), 0.05); d = smin(d, S.ell(ax, y, z, 0.05, 1.47, -0.085, 0.13, 0.13, 0.085), 0.05); d = smin(d, S.ell(ax, y, z, 0.085, 0.92, -0.06, 0.1, 0.112, 0.1), 0.035);
      d = smin(d, S.cone(ax, y, z, 0, 1.55, 0.0, 0, 1.76, 0.095, 0.088, 0.072), 0.045); d = smin(d, S.cone(ax, y, z, 0.03, 1.7, 0.09, 0.15, 1.545, 0.07, 0.034, 0.03), 0.04);
      // (the skin of the belly in folds under it, the navel)
      if (y < 1.05 && z > -0.05) d += 0.008 * Math.sin(y * 62 + 2.5 * vn(x * 5, 1, z * 5)) * c01((1.0 - y) / 0.05) * c01((y - 0.84) / 0.06) * c01(z / 0.08);
      return smax(d, -S.ell(ax, y, z, 0, 1.03, 0.385, 0.02, 0.024, 0.04), 0.014);
    };
    // (the rent: aslant along the lowest ribs of one side)
    const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], RENT = [[1.13, -1, 0.42, 0.0], [1.19, -0.86, 0.72, 0.04], [1.245, -0.6, 0.95, 0.08], [1.275, -0.34, 1, 0.1]].map(([y, a, c, u]) => skinAt(whole, [0, y, 0.05], [a, u, c], 0.5)), rent = (x, y, z) => Math.min(...[0, 1, 2].map((i) => { const a = RENT[i][0], b = RENT[i + 1][0]; return S.cap(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], 0); }));
    const torso = (x, y, z) => { const d = whole(x, y, z); return x < 0 && y > 1.02 && y < 1.4 && z > 0 ? smax(d, 0.03 - rent(x, y, z), 0.02) : d; };
    const sleeve = (x, y, z) => { const ax = Math.abs(x), m = dArm(0.14), f = dArm(0.4); let d = S.cone(ax, y, z, L.S[0], L.S[1], L.S[2], dEl[0], dEl[1], dEl[2], 0.07, 0.051); d = smin(d, S.ell(ax, y, z, m[0], m[1] - 0.012, m[2] - 0.012, 0.058, 0.09, 0.075), 0.03); d = smin(d, S.cone(ax, y, z, dEl[0], dEl[1], dEl[2], dHa[0], dHa[1], dHa[2], 0.05, 0.036), 0.02); return smin(d, S.ell(ax, y, z, f[0], f[1] - 0.006, f[2] - 0.006, 0.051, 0.062, 0.062), 0.03); };
    const legs = (x, y, z) => { const ax = Math.abs(x), H = L.H, F = L.F; let d = S.cone(ax, y, z, H[0], H[1], H[2], dK[0], dK[1], dK[2], 0.098, 0.066); d = smin(d, S.cone(ax, y, z, dK[0], dK[1], dK[2], F[0], F[1], F[2], 0.06, 0.044), 0.025); d = smin(d, S.ell(ax, y, z, lerp(dK[0], F[0], 0.35), lerp(dK[1], F[1], 0.35), lerp(dK[2], F[2], 0.35) - 0.02, 0.058, 0.1, 0.062), 0.03); return smin(d, S.ell(ax, y, z, dK[0], dK[1] + 0.01, dK[2] + 0.03, 0.044, 0.05, 0.036), 0.02); };
    const foot = (x, y, z) => { const u = Math.abs(x) - L.F[0]; let d = smin(legs(x, y, z), S.ell(u, y, z, 0, 0.036, 0.05, 0.046, 0.034, 0.095), 0.03); d = smin(d, S.ell(u, y, z, -0.002, 0.031, -0.03, 0.034, 0.031, 0.036), 0.02); for (let t = 0; t < 5; t++) d = smin(d, S.cap(u, y, z, -0.028 + t * 0.0145, 0.02, 0.12 - t * 0.006, -0.031 + t * 0.0165, 0.013, 0.154 - t * 0.012, t ? 0.0105 : 0.0145), 0.006); return d; };
    const all = (x, y, z) => { let d = torso(x, y, z); if (y > 1.05) d = smin(d, sleeve(x, y, z), 0.05); if (y < 1.05) d = smin(d, legs(x, y, z), 0.04); return d; };
    const trunk = (x, y, z) => { const d = torso(x, y, z); return y < 1.02 ? smin(d, legs(x, y, z), 0.045) : d; };
    const headF = (x, y, z) => {
      const ax = Math.abs(x), w = 0.004 * (vn(x * 30, y * 30, z * 30) - 0.5); let d = S.ell(ax, y, z, 0, 1.855, 0.1, 0.097, 0.105, 0.112); d = smin(d, S.ell(ax, y, z, 0, 1.8, 0.125, 0.082, 0.068, 0.086), 0.04); d = smin(d, S.ell(ax, y, z, 0.053, 1.79, 0.165, 0.042, 0.043, 0.036), 0.025);
      d = smin(d, S.cap(ax, y, z, 0.012, 1.873, 0.197, 0.062, 1.866, 0.175, 0.0145), 0.015); d = smin(d, S.cap(ax, y, z, 0, 1.763, 0.186, 0.034, 1.766, 0.172, 0.019), 0.018); d = smin(d, S.cone(ax, y, z, 0, 1.856, 0.2, 0, 1.822, 0.221, 0.0125, 0.011), 0.014);
      d = smax(d, -S.ell(ax, y, z, 0.041, 1.843, 0.21, 0.0265, x > 0 ? 0.027 : 0.021, 0.036), 0.007); d = smax(d, -S.ell(ax, y, z, 0.006, 1.802, 0.226, 0.0085, 0.016, 0.018), 0.005); d = smax(d, -S.ell(ax, y, z, 0, 1.728, 0.168, 0.052, 0.034, 0.075), 0.01);
      // (the cheeks drawn down by the jaw, the neck, what is left of the ears)
      d = smin(d, S.cone(ax, y, z, 0.066, 1.8, 0.115, 0.06, 1.72, 0.12, 0.02, 0.014), 0.015); d = smin(d, S.cone(ax, y, z, 0, 1.6, 0.03, 0, 1.76, 0.085, 0.088, 0.07), 0.04); d = smin(d, S.ell(ax, y, z, 0.1, 1.832, 0.092, 0.013, 0.029, 0.02), 0.01); return d + w;
    };
    const jawF = (x, y, z) => { const ax = Math.abs(x); let d = S.chain(ax, y, z, [[0.068, 1.79, 0.1], [0.063, 1.735, 0.125], [0.036, 1.7, 0.182], [0, 1.692, 0.198]], 0.022, 0.0195, 0.01); d = smin(d, S.ell(ax, y, z, 0, 1.688, 0.125, 0.052, 0.024, 0.075), 0.02); d = smin(d, S.ell(ax, y, z, 0, 1.658, 0.115, 0.034, 0.03, 0.05), 0.025); return smax(d, -S.ell(ax, y, z, 0, 1.738, 0.145, 0.04, 0.034, 0.066), 0.008); };
    // white where the water has bleached him, green, and purple where the blood has settled: below, and behind
    const coat = (f, s) => (x, y, z, nx, ny, nz, o) => {
      const p = fbm(x * 9, y * 9, z * 9), q = vn(x * 48, y * 48, z * 48), a = ao(f, x, y, z, nx, ny, nz, s), v = (0.5 + 0.85 * p) * (0.88 + 0.24 * q); o[0] = v; o[1] = v * 1.02; o[2] = v * 0.97;
      mix3(o, 0.36, 0.43, 0.27, c01((fbm(x * 5.5 + 20, y * 4, z * 5.5) - 0.46) * 7) * 0.7); mix3(o, 0.38, 0.25, 0.33, c01((fbm(x * 5 + 60, y * 4, z * 5) - 0.5) * 6 + c01(-nz) * 0.5 + c01((0.6 - y) / 0.5) * 0.8 - 0.3) * 0.7);
      if (y < 1.7) mix3(o, 1.12, 1.1, 1.02, c01(0.12 - Math.abs(y - 1.1)) / 0.12 * c01(z / 0.1) * 0.35); mix3(o, 0.22, 0.2, 0.15, c01((0.13 - y) / 0.13) * (0.35 + 0.6 * p)); if (x < 0 && y > 1 && y < 1.4 && z > 0) mix3(o, 0.24, 0.09, 0.1, c01((0.062 - rent(x, y, z)) / 0.035) * 0.85); const k = 0.35 + 0.65 * a; o[0] *= k; o[1] *= k * (0.98 + 0.02 * a); o[2] *= k;
    };
    const face = (f) => { const c = coat(f, 0.016); return (x, y, z, nx, ny, nz, o) => { c(x, y, z, nx, ny, nz, o); const ax = Math.abs(x); mix3(o, 0.17, 0.17, 0.14, c01((y - 1.905 + 1.05 * Math.max(0, 0.1 - z) + 0.03 * (vn(x * 40, y * 40, z * 40) - 0.5)) / 0.02) * 0.9); mix3(o, 0.12, 0.08, 0.1, c01((0.034 - hyp(ax - 0.041, y - 1.843, (z - 0.197) * 0.6)) / 0.015) * 0.9); mix3(o, 0.1, 0.05, 0.06, c01((0.018 - hyp(ax * 0.9, y - 1.802, z - 0.222)) / 0.009) * 0.9); const m = c01((0.026 - Math.abs(hyp(ax * 0.75, (y - 1.73) * 0.95, 0) - 0.042)) / 0.02) * c01((z - 0.12) / 0.04); mix3(o, 0.34, 0.26, 0.34, m * 0.7); if (hyp(ax * 0.8, y - 1.735, (z - 0.15) * 0.6) < 0.04) mix3(o, 0.09, 0.03, 0.04, 0.9); }; };
    const Fl = new Flesh(DB), c1 = coat(all, 0.03), UPR = () => true;
    Fl.add(carve(all, [-0.41, 1.46, -0.22], [0.41, 1.72, 0.24], 0.029, 0.9), { uv: 3, col: c1 }); Fl.add(carve(trunk, [-0.335, 0.7, -0.23], [0.335, 1.478, 0.42], 0.032, 0.9), { uv: 3, col: c1, own: [0, 9] });
    for (const s of [-1, 1]) {
      const bx = (f, a, b, c, fl, o) => Fl.add(carve(f, [s < 0 ? -b[0] : a[0], a[1], a[2]], [s < 0 ? -a[0] : b[0], b[1], b[2]], c, fl), o);
      bx(sleeve, [0.2, 1.08, -0.04], [0.4, 1.478, 0.48], 0.0215, 0.89, { uv: 3.4, col: coat(sleeve, 0.03), own: [9, 0], up: UPR }); bx(legs, [0.002, 0.13, -0.12], [0.25, 0.735, 0.2], 0.027, 0.88, { uv: 3.4, col: coat(legs, 0.03), up: UPR, own: [0, 9] }); bx(foot, [0.04, -0.01, -0.09], [0.21, 0.15, 0.19], 0.0165, 0.87, { uv: 5, col: coat(foot, 0.02), own: [0, 9] });
    }
    Fl.add(carve(headF, [-0.13, 1.695, -0.04], [0.13, 1.98, 0.25], 0.0138, 0.91), { uv: 5, col: face(headF), own: [0, 9] }); Fl.add(carve(jawF, [-0.1, 1.6, 0.03], [0.1, 1.83, 0.24], 0.0145, 0.88), { uv: 5, col: face(jawF), bone: id.jaw });
    // the hands: cut hanging (the fingers down, the palm behind), and put to the arms; the fingers spread, webbed with loose skin
    const FI = [0, 1, 2, 3].map((i) => { const x = -0.027 + 0.018 * i, l = [0.94, 1.06, 1, 0.84][i]; return [[x, -0.08, 0], [x * 1.45, -0.08 - 0.045 * l, 0.004], [x * 1.8, -0.08 - 0.083 * l, -0.012], [x * 1.95, -0.08 - 0.108 * l, -0.036]]; }), TH = [[-0.026, -0.02, -0.004], [-0.056, -0.045, -0.018], [-0.066, -0.078, -0.036]];
    const hand = (x, y, z) => { let d = S.ell(x, y, z, 0, -0.045, 0, 0.041, 0.05, 0.019); d = smin(d, S.cone(x, y, z, 0, 0.045, 0, 0, -0.02, 0, 0.037, 0.027), 0.02); for (const f of FI) d = smin(d, S.chain(x, y, z, f, 0.0125, 0.0092, 0.006), 0.012); return smin(d, S.chain(x, y, z, TH, 0.0135, 0.0098, 0.006), 0.014); };
    const HG = carve(hand, [-0.09, -0.22, -0.07], [0.08, 0.036, 0.04], 0.0122, 0.89), hc = coat(hand, 0.012), HM = [-1, 1].map((s) => new THREE.Matrix4().compose(V(s * dHa[0], dHa[1], dHa[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(-DL.T, 0, 0)), V(s, 1, 1)));
    [0, 1].forEach((i) => Fl.add(HG, { uv: 6, at: HM[i], bone: id['h' + i], col: (x, y, z, nx, ny, nz, o) => { hc(x + i * 3, y + 1.3, z, nx, ny, nz, o); const a = ao(hand, x, y, z, nx, ny, nz, 0.012), v = (0.86 + 0.3 * vn(x * 60, y * 60, z * 60)) * (0.4 + 0.6 * a); mix3(o, v, v * 0.99, v * 0.93, 0.7); mix3(o, 0.42, 0.33, 0.42, c01((-0.13 - y) / 0.05) * 0.8); } }));
    // (at the wrists the skin has come loose, and hangs in a frill)
    [0, 1].forEach((i) => Fl.add(drape((u, v) => { const a = u * TAU, r = 0.0375 + 0.008 * v + 0.0045 * Math.sin(a * 4 + i); return [Math.sin(a) * r, 0.05 - v * (0.034 + 0.03 * rn(Math.round(u * 9), 5 + i)), Math.cos(a) * r - 0.008 * v]; }, 9, 2, 1, 0.003), { uv: 6, at: HM[i], bone: id['h' + i], col: (x, y, z, nx, ny, nz, o) => { const v = 0.62 + 0.3 * vn(x * 60, y * 60, z * 60); o[0] = v; o[1] = v * 0.97; o[2] = v * 0.93; } }));
    // the veins, dark through the skin
    const BL = [0.27, 0.3, 0.38], BR = [0.5, 0.53, 0.53], run = (f, o, a, b, n, w, sd) => { const P = []; for (let i = 0; i <= n; i++) { const t = i / n, k = 0.16 * (rn(i, sd) - 0.5); P.push(skinAt(f, [lerp(o[0], o[3] === undefined ? o[0] : o[3], t), lerp(o[1], o[4] === undefined ? o[1] : o[4], t), lerp(o[2], o[5] === undefined ? o[2] : o[5], t)], [lerp(a[0], b[0], t) + k, lerp(a[1], b[1], t) + k * 0.7, lerp(a[2], b[2], t)], 0.5)); } Fl.crack(P, w, BL, BR, -0.0035, BR); };
    for (const s of [-1, 1]) { run(torso, [s * 0.03, 1.45, 0, s * 0.02, 1.2, 0.03], [s * 0.75, 0.45, 0.8], [s * 0.35, -0.3, 1], 7, 0.0075, 11 + s); run(torso, [0, 1.15, 0.03, 0, 1.02, 0.03], [s * 1, 0.5, 0.3], [s * 0.95, -0.35, 0.42], 6, 0.0065, 15 + s); run(torso, [0, 1.12, 0.03, 0, 1.0, 0.03], [s * 0.34, 0.8, 1], [s * 0.72, -0.5, 0.8], 7, 0.0065, 19 + s); const A = dArm(0.03), B = dArm(0.55); run(sleeve, [s * A[0], A[1], A[2], s * B[0], B[1], B[2]], [s * 0.9, 0.5, 0.2], [s * 0.2, 0.8, 0.6], 8, 0.006, 23 + s); run(headF, [0, 1.86, 0.1], [s * 0.9, 0.35, 0.4], [s * 0.42, 0.75, 0.75], 4, 0.0045, 27 + s); run(torso, [0, 1.06, 0.03, 0, 1.07, 0.03], [s * 0.55, 0.15, 0.91], [s * 1, 0.42, 0.66], 4, 0.0048, 31 + s); run(torso, [s * 0.05, 1.42, 0, s * 0.05, 1.12, 0], [s * 0.5, 0.2, -1], [s * 1, -0.1, 0.1], 6, 0.0065, 35 + s); run(legs, [s * lerp(DL.H[0], dK[0], 0.35), lerp(DL.H[1], dK[1], 0.35), dK[2] * 0.35, s * lerp(dK[0], DL.F[0], 0.5), lerp(dK[1], DL.F[1], 0.5), dK[2] * 0.5], [s * 0.9, 0.1, 0.5], [s * 0.4, 0, 0.9], 6, 0.006, 39 + s); }
    Fl.crack(RENT.map(([p, n]) => [mad(p, n, -0.012), n]), 0.026, [0.07, 0.015, 0.02], [0.27, 0.13, 0.13], -0.006, [0.27, 0.13, 0.13]);
    const out = { hide: (Fl.gain = 0.84, Fl).done() };

    // hair, weed, cloth, cord
    const Gr = new Flesh(DB), HAIR = [0.1, 0.1, 0.09], HTIP = [0.21, 0.21, 0.17];
    // (wet: it lies along the skull from the crown down, and hangs from there; over the left of the face it hangs before the eye)
    const hair = (a, l, w, sd, th0) => {
      const P = [], c = Math.cos(a), k = id['w' + (Math.abs(c) > 0.7 ? (c > 0 ? 0 : 2) : Math.sin(a) < 0 ? 1 : 3)], low = c > 0.35 ? 1.15 : 1.62, bk = c < 0 ? 0.05 : 0.018; let q;
      for (let j = 0; j < 4; j++) { const t = lerp(th0, low, j / 3), u = a + 0.12 * Math.sin(j * 1.7 + sd); const [p, n] = skinAt(headF, [0, 1.85, 0.1], [Math.sin(u) * Math.sin(t), Math.cos(t), Math.cos(u) * Math.sin(t)], 0.3); q = mad(p, n, 0.006 + 0.007 * rn(j, sd) + (c < 0.3 ? 0.004 : 0)); P.push(q); }
      for (let j = 1; j < 5; j++) { const t = j / 4; P.push([q[0] + 0.012 * Math.sin(t * 4 + sd) + Math.sin(a) * 0.02 * t, q[1] - l * t, q[2] + Math.cos(a) * bk * Math.sin(t * 2) + 0.01 * Math.sin(t * 5 + sd * 2)]); }
      Gr.band(P, [Math.cos(a), 0, -Math.sin(a)], (t) => w * (0.75 + 0.5 * Math.sin(t * 2.6)) * (1 - 0.85 * c01((t - 0.72) / 0.28)), { bone: k, col: (t, e) => { const v = e ? 0.75 : 1.15; return mix([HAIR[0] * v, HAIR[1] * v, HAIR[2] * v], [HTIP[0] * v, HTIP[1] * v, HTIP[2] * v], t); } });
    };
    for (let i = 0; i < 34; i++) { const a = -0.62 - (i / 33) * 4.9; hair(a + 0.1 * (rn(i, 1) - 0.5), (Math.cos(a) > 0.35 ? 0.2 : 0.17) + 0.16 * rn(i, 3), 0.015 + 0.008 * rn(i, 4), i * 1.7, 0.12 + 0.35 * rn(i, 6)); }
    for (const [a, l, w] of [[-0.42, 0.24, 0.012], [-0.24, 0.12, 0.009], [-0.05, 0.2, 0.006], [0.5, 0.05, 0.006], [0.78, 0.26, 0.012]]) hair(a, l, w, a * 9 + 4, 0.2);
    // (P from a place on him down: out over the skin at first, then hanging)
    const WD = (t, e) => { const q = 0.7 + 0.5 * t; return e ? [0.3 * q, 0.42 * q, 0.2 * q] : [0.42 * q, 0.55 * q, 0.27 * q]; }, hang2 = (p, n, l, bone, w, sd, X) => { const P = []; for (let i = 0; i <= 6; i++) { const t = i / 6; P.push([p[0] + n[0] * (0.012 + 0.03 * Math.sin(t * 1.6)) + 0.014 * Math.sin(t * 7 + sd), p[1] - l * t, p[2] + n[2] * (0.012 + 0.03 * Math.sin(t * 1.6)) + 0.012 * Math.sin(t * 6 + sd * 2)]); } Gr.band(P, X || [Math.cos(sd), 0, Math.sin(sd) * 0.6], (t) => w * (0.35 + 0.75 * Math.sin(0.35 + t * 2.5)) * (1 + 0.28 * Math.sin(t * 19 + sd)), { bone, col: WD }); };
    for (const [x, y, z, l, w, b] of [[-0.2, 1.62, 0.5, 0.42, 0.017, 'g0'], [-0.09, 1.6, 1, 0.52, 0.014, 'g0'], [0.17, 1.6, 0.7, 0.36, 0.016, 'g0'], [0.02, 1.58, 1, 0.24, 0.012, 'g0'], [-0.13, 1.58, -1, 0.5, 0.018, 'g1'], [0.08, 1.6, -1, 0.6, 0.016, 'g1'], [0.2, 1.58, -0.8, 0.4, 0.014, 'g1']]) { const [p, n] = skinAt(all, [x, 1.54, 0], [0, y - 1.55, z], 0.4); hang2(p, n, l, id[b], w, x * 17 + 3); }
    for (let i = 0; i < 4; i++) hang2(mad(lerp3(RENT[1][0], RENT[2][0], i / 2.4), RENT[1][1], -0.004), [-0.6, 0, 0.7], 0.24 + 0.14 * rn(i, 8), id.g2, 0.011 + 0.004 * rn(i, 9), i * 2.2);
    for (const [k, i, l] of [[0.17, 0, 0.24], [0.42, 0, 0.3], [0.33, 1, 0.26]]) { const q = dArm(k), s = i ? 1 : -1; hang2([s * q[0], q[1] - 0.04, q[2]], [0, 0, 0], l, id[k > 0.3 ? 'l' + i : 'u' + i], 0.014, k * 30); }
    const at0 = (y, a, u) => { const [p, n] = skinAt(all, [0, y, 0.0], [Math.sin(a), 0, Math.cos(a)], 0.5); return mad(p, n, u); };
    const cloth = (x, y, z, nx, ny, nz, o) => { const q = fbm(x * 12, y * 12, z * 12), v = (0.24 + 0.5 * q) * (1 - 0.35 * c01((0.8 - y) / 0.2)); o[0] = v * 1.02; o[1] = v; o[2] = v * 0.86; mix3(o, 0.28, 0.36, 0.2, c01((q - 0.52) * 7) * 0.5); };
    for (const [a0, a1, l, b, sd] of [[-1.15, 1.1, 0.34, 'c0', 5], [Math.PI - 1.2, Math.PI + 1.25, 0.4, 'c1', 9]]) { const A = []; for (let i = 0; i <= 9; i++) A.push(at0(0.955 + 0.006 * Math.sin(i * 2.3), lerp(a0, a1, i / 9), 0.011 + 0.006 * (i % 2))); const fr = b === 'c0' ? 1 : -1; Gr.add(plain(rag(A, [0, -1, fr * 0.12], l, 4, sd, (u, v) => [0, 0, fr * (0.034 * v * Math.sin(u * 21 + sd) - 0.02 * v)])), { uv: 3, col: cloth, bone: id[b] }); }
    Gr.rope(Array.from({ length: 19 }, (_, i) => at0(0.96 + 0.012 * Math.sin(i * 1.2), (i / 18) * TAU, 0.014)), () => 0.0135, { n: 5, bone: id.hips, col: (t) => { const v = Math.round(t * 54) % 2 ? 0.62 : 0.42; return [v, v * 0.92, v * 0.72]; } });
    out.gear = Gr.done();

    // teeth, nails, shells, iron
    const W = new Flesh(DB), TK = (t) => mix([0.42, 0.36, 0.24], [0.78, 0.74, 0.58], c01(t * 1.6)), NAIL = (t) => [0.24 + 0.1 * t, 0.22 + 0.1 * t, 0.17 + 0.08 * t], IRON = (x, y, z, nx, ny, nz, o) => { const q = fbm(x * 40, y * 40, z * 40); o[0] = 0.2 + 0.22 * q; o[1] = 0.165 + 0.15 * q; o[2] = 0.14 + 0.1 * q; };
    for (let i = 0; i < 9; i++) { const u = (i - 4) / 4; if (i === 2 || i === 5) continue; W.spike([u * 0.036, 1.757 + 0.003 * u * u, 0.194 - 0.022 * u * u], [0, -1, -0.05 + 0.2 * (rn(i, 21) - 0.5)], 0.02 + 0.007 * rn(i, 22), 0.0055, { n: 4, s: 1, cut: 0.55, bone: id.head, col: TK }); }
    for (let i = 0; i < 9; i++) { const u = (i - 4) / 4; if (i === 1 || i === 6) continue; W.spike([u * 0.042, 1.706 + 0.012 * u * u, 0.196 - 0.045 * u * u], [0, 1, -0.05 + 0.2 * (rn(i, 23) - 0.5)], 0.019 + 0.007 * rn(i, 24), 0.0055, { n: 4, s: 1, cut: 0.5, bone: id.jaw, col: TK }); }
    W.add(plain(new THREE.SphereGeometry(1, 8, 5)), { at: new THREE.Matrix4().compose(V(0.006, 1.716, 0.15), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0.1, 0.06)), V(0.023, 0.012, 0.046)), bone: id.jaw, uv: 1, col: (x, y, z, nx, ny, nz, o) => { const v = 0.8 + 0.3 * vn(x * 5, y * 5, z * 5); o[0] = 0.3 * v; o[1] = 0.17 * v; o[2] = 0.24 * v; } });
    for (const i of [0, 1]) { const s = i ? 1 : -1; for (const f of FI.concat([TH])) { const m = f.length - 1, a = V(f[m][0], f[m][1], f[m][2]).applyMatrix4(HM[i]), b = V(f[m][0] - f[m - 1][0], f[m][1] - f[m - 1][1], f[m][2] - f[m - 1][2]).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(-DL.T, 0, 0))); W.spike(a.toArray(), [b.x * s, b.y, b.z], 0.032, 0.0072, { n: 5, s: 1, bone: id['h' + i], col: NAIL }); } for (let t = 0; t < 5; t++) W.spike([s * (L.F[0] - 0.031 + t * 0.0165), 0.019, 0.156 - t * 0.012], [0, -0.1, 1], 0.017, 0.0068, { n: 4, s: 1, cut: 0.5, bone: id['f' + i], col: NAIL }); }
    // (barnacles: a crowd on the left shoulder and down the back, a few on the skull)
    for (let i = 0; i < 30; i++) {
      const hd = i > 25, u = rn(i, 31), v = rn(i, 32), [p, n] = hd ? skinAt(headF, [0, 1.85, 0.1], [0.8, 0.5 + 0.5 * v, -0.3 + 0.9 * u], 0.25) : i < 15 ? skinAt(all, [-0.2 - 0.09 * u, 1.55, 0], [-0.5 * u, 1, (v - 0.55) * 2.4], 0.3) : skinAt(all, [(u - 0.45) * 0.3, 1.3 + 0.26 * v, 0], [(u - 0.45) * 0.4, 0.2, -1], 0.4), r = 0.008 + 0.012 * rn(i, 33) * rn(i, 34);
      W.spike(p, mad(n, [rn(i, 35) - 0.5, rn(i, 36) - 0.5, rn(i, 37) - 0.5], 0.5), r * 1.25, r, { n: 6, s: 1, cut: 0.52, sink: 0.35, w: hd ? [[id.head, 1]] : undefined, col: (t) => (t > 0.5 ? [0.2, 0.19, 0.17] : [0.72, 0.7, 0.6]) });
    }
    const tor = (r, t, a, b) => plain(new THREE.TorusGeometry(r, t, a, b)), put = (p, rx, ry, sc) => new THREE.Matrix4().compose(V(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), V(sc || 1, 1, 1));
    W.add(tor(0.062, 0.0135, 5, 12), { at: put([-0.119, 0.135, 0.008], Math.PI / 2 + 0.12, 0), bone: id.b0, uv: 5, col: IRON }); for (let i = 0; i < 6; i++) W.add(tor(0.0195, 0.0062, 4, 7), { at: put([-0.122 + 0.02 * Math.sin(i * 1.1), Math.max(0.012, 0.128 - i * 0.034), -0.068 - i * 0.03], i % 2 ? 0.5 : Math.PI / 2, i % 2 ? Math.PI / 2 : 0.3, 0.72), bone: id.n0, uv: 5, col: IRON });
    out.wet = W.done();
    const Y = new Flesh(DB); Y.add(plain(new THREE.SphereGeometry(0.0115, 8, 6)), { to: [-0.0395, 1.842, 0.1885], bone: id.head, uv: 1, col: (x, y, z, nx, ny, nz, o) => { o[0] = o[1] = o[2] = 1; } }); out.eye = Y.done();
    out.K = {
      bones: DB, big: 0.95, up: true, back: [0, -0.4, -0.9], at: (t, a) => skinAt(all, [0, lerp(1.56, 0.95, t), 0], [Math.sin(a), 0.5 * (1 - t) * (1 - t), -Math.cos(a)], 0.5),
      horns: [-1, 1].map((s) => [[s * 0.062, 1.935, 0.12], [s * 0.75, 0.75, -0.1], id.head]), hornL: 0.7, hornR: 1.0,
      mask: (M, col) => M.add(carve((x, y, z) => smax(smax(headF(x, y, z) - 0.0055, 1.822 + 0.02 * c01(Math.abs(x) / 0.08) + (vn(x * 60, 3, z * 60) - 0.5) * 0.02 - y, 0.004), -hyp(Math.abs(x) - 0.041, y - 1.843, (z - 0.19) * 0.7) + 0.026, 0.004), [-0.12, 1.79, 0.09], [0.12, 1.98, 0.25], 0.0145, 0.91), { bone: id.head, uv: 5, col: (x, y, z, nx, ny, nz, o) => { const c = col(0.4 + 0.5 * vn(x * 40, y * 40, z * 40)), cr = Math.abs(vn(x * 34 + 9, y * 34, z * 24) - 0.5) < 0.018 ? 0.45 : 1; o[0] = c[0] * cr; o[1] = c[1] * cr; o[2] = c[2] * cr; } }),
    };
    return out;
  };
  const drownedSolve = (J, inner, st) => {
    const id = DB.id, F = V(), H = V(), foot = V(), pole = V(), qk = new THREE.Quaternion(), CUTQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(DL.T, 0, 0)), D = [-1, 1].map((s) => [way(side(DL.H, s), side(dK, s)), way(side(dK, s), side(DL.F, s))]);
    return (R) => {
      const P = R.pos, Q = R.rot, q0 = Q[id.hips], sz = J.spine.scale.z - 1; where(J.hips, inner, P[id.hips], q0); where(J.spine, inner, P[id.chest], Q[id.chest]); where(J.head, inner, P[id.head], Q[id.head]);
      // (the belly between the two, coming after; when a move swells the trunk, it is the belly that comes forward)
      hangOn(R, id.gut, id.chest, st.gx, st.gy, 0); Q[id.gut].slerp(q0, 0.45); if (sz > 0.001) P[id.gut].add(_w.set(0, sz * 0.12, sz * 0.38).applyQuaternion(Q[id.gut]));
      hangOn(R, id.neck, id.chest); Q[id.neck].slerp(Q[id.head], 0.5); hangOn(R, id.jaw, id.head, st.jaw, 0, st.jaw * 0.25);
      let fw = 0, bk = 0;
      for (const i of [0, 1]) {
        const s = i ? 1 : -1, a = J.arms[i]; [[a.sh, 'u'], [a.el, 'l'], [a.hand, 'h']].forEach(([j, k]) => { where(j, inner, P[id[k + i]], Q[id[k + i]]); Q[id[k + i]].multiply(CUTQ); });
        where(J.L[i].kn, inner, foot, qk); foot.add(_w.set(0, -0.345, 0).applyQuaternion(qk)); const flat = flatness(Math.max(foot.y - DL.F[1], 0), 0.22, q0);
        H.set(s * DL.H[0], DL.H[1] - 0.89, DL.H[2]).applyQuaternion(q0).add(P[id.hips]); F.set(foot.x, Math.max(foot.y, DL.F[1] * flat), foot.z);
        two(R, id['a' + i], id['b' + i], id['f' + i], H, F, q0, D[i], DL.ta, DL.tb, pole.set(s * 0.15, 0, 1).applyQuaternion(q0)); toes(R, id['b' + i], id['f' + i], flat, 0.5);
        const z = _K.sub(H).applyQuaternion(qk.copy(q0).invert()).z / DL.ta; if (z - 0.2 > fw) fw = z - 0.2; if (-z > bk) bk = -z;
      }
      hangOn(R, id.c0, id.hips, -fw * 0.95 + st.cl, 0, 0); hangOn(R, id.c1, id.hips, bk * 0.9 + st.cl, 0, 0);
      // (hair and weed hang down, however he bends)
      for (let i = 0; i < 4; i++) { const k = id['w' + i]; hangOn(R, k, id.head); Q[k].slerp(_q2.setFromEuler(_e.set(st.cl * (i === 2 ? 1.4 : 0.9) + (i ? 0 : -0.05), 0, st.gy * 0.8)), 0.62); }
      for (const [k, p, w] of [[id.g0, id.chest, 0.7], [id.g1, id.chest, 0.55], [id.g2, id.gut, 0.8], [id.n0, id.b0, 1]]) { hangOn(R, k, p); Q[k].slerp(_q2.setFromEuler(_e.set(k === id.n0 ? 0 : st.cl * 1.3, 0, st.gy * 0.9)), w); }
    };
  };

  // ---------------------------------------------------------------- put together
  const joint = X.joint, CUT = { hound: houndGeo, imp: impGeo, brute: bruteGeo, shaman: shamanGeo, drowned: drownedGeo }, MADE = {}, STUB = {};
  // a kind's shapes: cut at the first asking and kept (a body's removal throws away its materials, never these). thin: asked only for its
  // materials (warmup.js), before the kind has been cut: a speck with the same things at its corners
  const speck = (al) => { const F = new Flesh([{ near: [] }]); if (al) F.al = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]; F.add(plain(new THREE.TetrahedronGeometry(0.001)), { bone: 0, col: () => {} }); return F.done(); };
  // (the marks of all its variants with it: made as the kind is, behind the start's or an area's black, never as the first of them comes)
  const cut = (k) => { const K = (MADE[k] = CUT[k]()); if (K.K) for (const o in GLOW) MADE[k + '|' + o] = marks(o, K.K); return K; };
  const geo = (k, thin) => MADE[k] || (thin ? STUB[k] || (STUB[k] = { hide: speck(), wet: speck(), eye: speck(), gear: speck(), wisps: speck(true) }) : cut(k));
  // the surface under the colours of the corners (gfx.js), the material's own colour the variant's
  const dress = (mat, tex, o) => { const t = tex && GX().tex ? GX().tex(tex) : null; mat.vertexColors = true; mat.metalness = 0; mat.map = t ? t.map : null; mat.normalMap = t ? t.normalMap : null; mat.roughnessMap = t ? t.orm : null; mat.aoMap = t ? t.orm : null; Object.assign(mat, o || {}); mat.needsUpdate = true; return mat; };
  // The eyes. Near by they are small, wet and deep; in the dark they throw back what light there is, as a beast's do, and are what gives a
  // foe away at a distance: the darker the place and the farther off, the larger and brighter the point of light (far: by how much, m).
  // Drawn a little ahead of themselves, so that no lid shuts it off. A sight that brings the foe near shows the eye as it is near by
  const EYES = { hound: 0.0078, imp: 0.0148, brute: 0.0085, shaman: 0.009, drowned: 0.008 }, SHINE = 2.5;
  let duskT = -1, dusk = 0;
  const lumi = (l) => (l ? (l.color.r * 0.2126 + l.color.g * 0.7152 + l.color.b * 0.0722) * l.intensity : 0);
  const darkness = () => { const t = performance.now(); if (t - duskT > 100) { duskT = t; const L = G.game && G.game.lights; dusk = L ? 1 - 0.85 * sm((lumi(L.hemi) + lumi(L.amb) - 0.45) / 0.45) : 1; } return dusk; };
  const eyeKey = () => 'fa-eye';
  const eyes = (m, far, base) => {
    const u = (m.userData.faEye = { value: 0 }); m.userData.faBase = base; m.userData.faFar = far; m.emissiveIntensity = base;
    m.onBeforeCompile = (sh) => { sh.uniforms.uFaEye = u; sh.vertexShader = 'uniform float uFaEye;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * uFaEye;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 fe = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + uFaEye * 2.5, 1.0); gl_Position.z = fe.z / fe.w * gl_Position.w; }'); };
    m.customProgramCacheKey = eyeKey;
  };
  function eyeshine(r, sc, cam, g, m) {
    const D = m.userData; if (!D.faEye) return; const e = this.matrixWorld.elements, c = cam.matrixWorld.elements, d = hyp(e[12] - c[12], e[13] + 1 - c[13], e[14] - c[14]) * 1.303 / cam.projectionMatrix.elements[5], k = darkness() * sm((d - 2.2) / 4.8);
    D.faEye.value = D.faFar * k; m.emissiveIntensity = lerp(D.faBase, Math.max(D.faBase, SHINE), k);
  }
  const hung = (root, g, mat, rig, ball) => { const h = new Hide(g, mat, rig, ball); root.add(h); return h; };
  // the whole of a body hung on its bones: the hide, what is wet, the eyes, the marks of its variant. (M.orn is put by for a while:
  // enemies.js would stick its own on. The table of the bones goes with the body's first material to be thrown away)
  const hang = (kind, root, M, opts, def, rig, ball) => {
    const thin = opts && opts.raw === 2, K = geo(kind, thin); hung(root, K.hide, M.skin, rig, ball); hung(root, K.wet, M.tooth, rig, ball); eyes(M.eye, EYES[kind], M.eye.emissiveIntensity); hung(root, K.eye, M.eye, rig, ball).onBeforeRender = eyeshine; if (K.gear && kind !== 'hound' && kind !== 'imp') hung(root, K.gear, M.sec, rig, ball);
    // (a variant of a field's own foe comes without its mark: fieldvars.js would grow one out of the joints' own shapes, and there are none)
    const of = def.orn || (def.base && ((G.ENEMY_VARIANTS || []).find((v) => v.key === def.variant) || {}).orn); if (of && !M.orn) { M.orn = X.ornMat(of); M.all.push(M.orn); }
    if (M.orn && GLOW[of]) { const g = MADE[kind + '|' + of] || K[of] || K.hide; hung(root, g, ornLook(M.orn, of), rig, ball); M.faOrn = M.orn; M.orn = null; }
    M.skin.addEventListener('dispose', () => rig.dispose()); return K;
  };

  // What a body is hit by: balls, each on a bone of its hide and so where the flesh is however it moves. [the bone, how large, where (as the
  // hide was cut), 2: and one more on the other side]. Chosen over all its poses, twelve at the most with the head's: none stands out of the
  // body more than 10 cm, and nearly all one sees of it is within 10 cm of one (not a horn, a staff, a rag's end; more is left bare on the
  // ogre, 3 m high). The first is the largest: the middle of the body to all that asks for it
  class Balls extends THREE.Object3D {
    constructor(rig, L) {
      super(); if (!rig) return; this.rig = rig; this.on = []; this.hits = []; const id = rig.kit.id;
      for (const [b, r, x, y, z, two] of L) for (let i = 0; i < (two || 1); i++) {
        const k = id[i && id[b.slice(0, -1) + '1'] !== undefined && b.endsWith('0') && Math.abs(rig.kit[id[b]].at[0]) > 0.02 ? b.slice(0, -1) + '1' : b], a = rig.kit[k].at; let n = this.on.find((q) => q.k === k); if (!n) this.on.push((n = { k, matrixWorld: new THREE.Matrix4() }));
        this.hits.push({ n, r: r / 1.15, part: 'body', o: V((i ? -x : x) - a[0], y - a[1], z - a[2]) });
      }
    }
    updateMatrixWorld() { const R = this.rig; if (!R || !this.parent) return; if (R.solve) R.solve(R); for (const n of this.on) n.matrixWorld.compose(R.pos[n.k], R.rot[n.k], WHOLE).premultiply(this.parent.matrixWorld); }
  }
  const WHOLE = V(1, 1, 1), hitBy = (root, rig, head, L) => { const b = new Balls(rig, L); root.add(b); return [head].concat(b.hits); };

  B.houndA = function (root, M, opts, def) {
    const body = joint(root, 0, 0.78, 0), neck = joint(body, 0, 0.12, 0.48), head = joint(neck, 0, 0.06, 0.12), jaw = joint(head, 0, -0.035, 0.03), tail = joint(body, 0, 0.08, -0.48);
    const leg = (x, z) => { const hip = joint(body, x, -0.05, z); return { hip, kn: joint(hip, 0, -0.36, 0) }; }, L = [leg(-0.15, 0.35), leg(0.15, 0.35), leg(-0.15, -0.35), leg(0.15, -0.35)];
    const J = { body, neck, head, jaw, tail, L }, rig = new Rig(HB, houndSolve(J, root)), ball = new THREE.Sphere(V(0, 0.6, 0.1), 1.25);
    dress(M.skin, 'fa_pelt', { roughness: 1 }); dress(M.tooth, null, { roughness: 0.34 }); M.tooth.color.set(0xffffff);
    M.eye.emissiveIntensity = 2.1; M.eye.roughness = 0.2;
    hang('hound', root, M, opts, def, rig, ball);
    return {
      J, h: 1.15, r: 0.5, rig,
      noCore: true, hits: hitBy(root, rig, { n: head, r: 0.2, part: 'head', o: V(0, -0.02, 0.04) }, [['body', 0.26, 0, 0.76, 0.25], ['rear', 0.23, 0, 0.81, -0.36], ['body', 0.18, 0, 1.06, -0.02], ['body', 0.21, 0, 0.76, 0.04], ['body', 0.21, 0, 1.06, 0.32], ['rl0', 0.12, -0.11, 0.5, -0.32, 2], ['fl0', 0.1, -0.15, 0.07, 0.38, 2], ['rp0', 0.1, -0.13, 0.06, -0.41, 2]]),
      orn: { head, back: body, backZ: [-0.3, 0.4], backY: 0.22 },
      // a trot: the legs in crossed pairs, each picked up as it comes forward; low and coiled as it gathers itself, open-mouthed as it goes
      animate(a) {
        const w = a.walk, mv = a.mv, t = a.t;
        for (let i = 0; i < 4; i++) { const p = w + (i === 1 || i === 2 ? Math.PI : 0), l = L[i]; l.hip.rotation.x = Math.sin(p) * 0.7 * mv; l.hip.rotation.y = 0; l.hip.rotation.z = 0; l.kn.rotation.x = Math.max(0, -Math.cos(p - 0.25)) * (i < 2 ? 0.95 : 0.8) * mv; }
        const br = Math.sin(t * 2.6) * (1 - mv);
        body.position.y = 0.78 + Math.abs(Math.sin(w)) * 0.045 * mv - a.wind * 0.18 + br * 0.006;
        body.rotation.x = a.wind * 0.25 - a.atk * 0.3 + Math.sin(w * 2) * 0.02 * mv;
        jaw.rotation.x = 0.17 + a.atk * 0.7 + a.wind * 0.3 + Math.sin(t * 3) * 0.05 + (a.wind > 0 ? Math.sin(t * 41) * 0.02 : 0);
        neck.rotation.x = 0.1 - 0.12 * mv + Math.sin(w * 2 + 0.6) * 0.05 * mv + br * 0.02;
        head.rotation.x = -a.flinch * 0.5 + a.wind * 0.3 - 0.02;
        tail.rotation.y = Math.sin(t * 2.1) * 0.16 + Math.sin(w) * 0.25 * mv; tail.rotation.x = -0.2 + 0.55 * mv + 0.5 * a.atk;
      },
    };
  };

  B.bruteA = function (root, M, opts, def) {
    const hips = joint(root, 0, 1.25, 0), torso = joint(hips, 0, 0.2, 0), head = joint(torso, 0, 1.0, 0.25), arms = [-1, 1].map((s) => { const sh = joint(torso, s * 0.62, 0.7, 0), el = joint(sh, 0, -0.68, 0); return { sh, el, hand: joint(el, 0, -0.66, 0) }; }), club = joint(arms[1].hand, 0, 0, 0), L = [-1, 1].map((s) => { const hip = joint(hips, s * 0.3, -0.2, 0); return { hip, kn: joint(hip, 0, -0.55, 0) }; });
    const J = { hips, torso, head, arms, L, club }, st = { jaw: 0.06, gx: 0, gy: 0, gz: 0, cl: 0 }, rig = new Rig(OB, bruteSolve(J, root, st));
    dress(M.skin, 'fa_hide', { roughness: 0.96 }); dress(M.tooth, null, { roughness: 0.5 }); M.tooth.color.set(0xffffff); dress(M.sec, 'fa_hide', { roughness: 1 }); M.eye.emissiveIntensity = 1.4; M.eye.roughness = 0.2;
    hang('brute', root, M, opts, def, rig, new THREE.Sphere(V(0, 1.5, 0.1), 2.3));
    return {
      J, h: 3.0, r: 0.95, rig,
      noCore: true, hits: hitBy(root, rig, { n: head, r: 0.28, part: 'head', o: V(0, -0.04, -0.04) }, [['chest', 0.44, 0, 1.84, -0.03], ['chest', 0.435, 0, 2.14, -0.16], ['hips', 0.4, 0, 1.3, 0.07], ['l0', 0.22, -0.62, 1.04, 0.01, 2], ['u0', 0.24, -0.6, 1.94, 0.02, 2], ['a0', 0.24, -0.3, 0.7, 0.04, 2], ['b0', 0.18, -0.32, 0.13, 0.01, 2]]),
      orn: { head, back: torso, backZ: [-0.3, -0.2], backY: 0.9 },
      // every step a fall caught in time: the weight goes over on to the leg it stands on, the belly after it
      animate(a) {
        const w = a.walk * 0.8, mv = a.mv, t = a.t, idle = 1 - mv, br = Math.sin(t * 1.5), sw = Math.sin(w);
        for (const i of [0, 1]) { const p = w + i * Math.PI; L[i].hip.rotation.x = Math.sin(p) * 0.5 * mv; L[i].kn.rotation.x = Math.max(0, -Math.cos(p - 0.3)) * 0.75 * mv; }
        arms[0].sh.rotation.x = -sw * 0.4 * mv - a.wind * 2.5 + a.atk * 3; arms[1].sh.rotation.x = sw * 0.4 * mv - a.wind * 2.8 + a.atk * 3.4;
        arms[0].sh.rotation.z = -0.1 - 0.02 * br; arms[1].sh.rotation.z = 0.1 + 0.02 * br;
        for (const i of [0, 1]) { arms[i].el.rotation.x = -(0.32 + 0.12 * Math.max(0, i ? -sw : sw) * mv + 0.45 * a.wind) * (1 - a.atk); arms[i].hand.rotation.x = 0; }
        torso.rotation.x = 0.15 - a.wind * 0.35 + a.atk * 0.6 - a.flinch * 0.2 + 0.015 * br; torso.rotation.z = sw * 0.075 * mv;
        head.rotation.x = -0.12 + 0.03 * Math.sin(t * 1.5 - 0.7) - 0.25 * a.wind; head.rotation.z = -sw * 0.05 * mv + 0.05 * Math.sin(t * 0.8) * idle;
        hips.position.y = 1.25 + Math.abs(sw) * 0.06 - a.atk * 0.25; hips.position.x = -sw * 0.035 * mv;
        st.jaw = 0.05 + 0.03 * (1 + br) + 0.42 * a.wind + 0.3 * a.atk + 0.3 * a.flinch; st.gx = 0.05 * Math.sin(w * 2 - 1.1) * mv + 0.12 * a.wind - 0.2 * a.atk; st.gy = Math.sin(w - 0.9) * 0.09 * mv; st.gz = 0.012 * br * idle + 0.028 * Math.sin(w * 2 - 1.3) * mv; st.cl = 0.03 * Math.sin(t * 1.9) + 0.08 * Math.sin(w * 2 - 0.8) * mv;
      },
    };
  };

  B.shamanA = function (root, M, opts, def) {
    const hips = joint(root, 0, 0.9, 0), torso = joint(hips, 0, 0.1, 0), head = joint(torso, 0, 0.78, 0.03), arms = [-1, 1].map((s) => { const sh = joint(torso, s * 0.3, 0.55, 0); return { sh, hand: joint(sh, 0, -0.5, 0.05) }; }), staff = joint(arms[1].hand, 0, 0, 0), orbs = [];
    for (let i = 0; i < 3; i++) { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0x8fd0ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); o.scale.setScalar(0.25); torso.add(o); orbs.push(o); }
    const J = { torso, head, arms, staff, orbs }, st = { w: 0, mv: 0, sx: 0, sz: 0, lx: 0, lz: 0 }, rig = new Rig(SB, shamanSolve(J, root, st));
    dress(M.skin, 'fa_sack', { roughness: 1 }); dress(M.tooth, 'fa_hide', { roughness: 0.85 }); M.tooth.color.set(0xffffff); dress(M.sec, 'fa_hide', { roughness: 0.95 }); M.eye.emissiveIntensity = 1.6; M.eye.roughness = 0.2;
    hang('shaman', root, M, opts, def, rig, new THREE.Sphere(V(0, 1.15, 0), 1.6));
    return {
      J, h: 2.0, r: 0.42, rig,
      noCore: true, hits: hitBy(root, rig, { n: head, r: 0.19, part: 'head', o: V(0, 0, -0.02) }, [['chest', 0.31, 0, 1.36, -0.06], ['hips', 0.26, 0, 0.86, -0.02], ['l0', 0.16, -0.32, 1.22, -0.13, 2], ['k3', 0.2, -0.13, 0.56, -0.06], ['k1', 0.2, 0.13, 0.56, -0.07], ['k0', 0.2, 0, 0.58, 0.1], ['k2', 0.18, 0, 0.47, -0.16], ['l0', 0.12, -0.34, 1.07, 0.02, 2], ['e1', 0.1, 0.24, 0.36, -0.08]]),
      orn: { head, back: torso, backZ: [-0.15, -0.15], backY: 0.5 },
      // leaning on its pole, breathing hard; the pole kept upright whatever the arm does
      animate(a) {
        const w = a.walk, mv = a.mv, t = a.t, idle = 1 - mv, br = Math.sin(t * 2.1), R = arms[1].sh.rotation, Lf = arms[0].sh.rotation;
        hips.position.y = 0.9 + Math.abs(Math.sin(w)) * 0.035 * mv - 0.012 * (1 + br) * idle; hips.rotation.x = 0.05 * mv;
        R.x = -0.4 - a.wind * 1.8 - a.atk * 0.95 + 0.1 * Math.sin(w) * mv; R.z = 0.05; Lf.x = -0.2 - a.wind * 1.2 - 0.14 * Math.sin(w) * mv + 0.05 * br * idle; Lf.z = -0.06;
        staff.rotation.x = -R.x * 0.94 - 0.05 - 0.12 * a.wind + 0.55 * a.atk;
        orbs.forEach((o, i) => { const an = t * 2 + i * 2.1; o.position.set(Math.cos(an) * 0.6, 0.6 + Math.sin(t * 3 + i) * 0.15, Math.sin(an) * 0.6); });
        head.rotation.y = Math.sin(t) * 0.3; head.rotation.x = 0.1 + 0.03 * br - 0.25 * a.wind - a.flinch * 0.4; head.rotation.z = 0.08 * Math.sin(t * 0.63); torso.rotation.x = 0.1 + 0.02 * br - 0.12 * a.wind + 0.2 * a.atk - 0.25 * a.flinch;
        st.w = w; st.mv = mv; st.sx = 0.07 * mv + 0.03 * Math.sin(t * 1.3) + 0.04 * Math.sin(w * 2 - 0.6) * mv - 0.1 * a.atk; st.sz = 0.025 * Math.sin(t * 0.9 + 1) + 0.05 * Math.sin(w - 0.5) * mv; st.lx = 0.12 * mv + 0.04 * Math.sin(t * 1.3 - 0.9) + 0.06 * Math.sin(w * 2 - 1.6) * mv; st.lz = 0.03 * Math.sin(t * 0.9) + 0.07 * Math.sin(w - 1.3) * mv;
      },
    };
  };

  B.drownedA = function (root, M, opts, def) {
    const hips = joint(root, 0, 0.89, 0), spine = joint(hips, 0, 0.08, 0), head = joint(spine, 0, 0.76, 0.1125), arms = [-1, 1].map((s) => { const sh = joint(spine, s * 0.3, 0.6, 0), el = joint(sh, 0, -0.3, 0); return { sh, el, hand: joint(el, 0, -0.3, 0) }; }), L = [-1, 1].map((s) => { const hip = joint(hips, s * 0.12, -0.04, 0); return { hip, kn: joint(hip, 0, -0.42, 0) }; });
    const J = { hips, spine, head, arms, L, h: 2.049, hipY: 0.89 }, st = { jaw: 0, gx: 0, gy: 0, cl: 0 }, rig = new Rig(DB, drownedSolve(J, root, st));
    dress(M.skin, 'fa_hide', { roughness: 0.84 }); dress(M.tooth, null, { roughness: 0.7 }); M.tooth.color.set(0xffffff); dress(M.sec, null, { roughness: 0.88 }); M.eye.emissiveIntensity = 1.4; M.eye.roughness = 0.15;
    hang('drowned', root, M, opts, def, rig, new THREE.Sphere(V(0, 1.05, 0.15), 1.5));
    return {
      J, h: 2.049, r: 0.45, rig,
      noCore: true, hits: hitBy(root, rig, { n: head, r: 0.18, part: 'head', o: V(0, 0.1, 0) }, [['gut', 0.32, 0, 1.06, 0.07], ['chest', 0.24, 0, 1.4, -0.03], ['a0', 0.14, -0.11, 0.43, 0.05, 2], ['u0', 0.16, -0.25, 1.5, 0.04, 2], ['b0', 0.12, -0.13, 0.14, 0.02, 2], ['h0', 0.12, -0.3, 1.14, 0.37, 2], ['hips', 0.16, 0, 0.74, 0.02]]),
      orn: { head, back: spine, backZ: [-0.2, -0.2], backY: 0.4 },
      // the arms out before him, the hands hanging from the wrists; each step a lurch, the belly after it
      animate(a) {
        const w = a.walk, mv = a.mv, t = a.t, sw = Math.sin(w), idle = 1 - mv, br = Math.sin(t * 1.1);
        L[0].hip.rotation.x = -sw * 0.42 * mv; L[1].hip.rotation.x = sw * 0.42 * mv; L[0].kn.rotation.x = Math.max(0, sw) * 0.7 * mv; L[1].kn.rotation.x = Math.max(0, -sw) * 0.7 * mv;
        hips.position.y = 0.89 + Math.abs(sw) * 0.03 * mv; hips.position.x = sw * 0.03 * mv; hips.rotation.z = -sw * 0.05 * mv;
        spine.rotation.x = 0.28 - a.wind * 0.2 + a.atk * 0.3 - a.flinch * 0.4 + 0.015 * br; spine.rotation.z = sw * 0.09 * mv + 0.02 * Math.sin(t * 0.7) * idle; spine.rotation.y = 0;
        head.rotation.y = Math.sin(t * 1.3) * 0.15; head.rotation.x = -0.1 + 0.04 * br - 0.15 * a.wind; head.rotation.z = 0.16 + 0.05 * Math.sin(t * 0.6) - sw * 0.06 * mv;
        for (const s of [0, 1]) { const A = arms[s]; A.sh.rotation.x = -1.3 - a.wind * 0.6 + a.atk * 0.6 + Math.sin(t * 2 + s) * 0.08; A.sh.rotation.z = (s ? -1 : 1) * (0.2 + a.wind * 0.4); A.el.rotation.x = -(0.12 + 0.08 * s) * (1 - a.atk); A.hand.rotation.x = 0.5 - 0.75 * a.wind - 0.2 * a.atk + 0.06 * Math.sin(t * 1.7 + s * 2); }
        st.jaw = 0.05 + 0.05 * (1 + br) * 0.5 + 0.2 * a.wind + 0.12 * a.atk + 0.15 * a.flinch; st.gx = 0.05 * Math.sin(w * 2 - 1.1) * mv + 0.06 * a.wind; st.gy = 0.08 * Math.sin(w - 0.9) * mv + 0.015 * Math.sin(t * 0.8); st.cl = 0.08 * mv + 0.05 * Math.sin(t * 1.6) * (0.5 + 0.5 * mv) + 0.05 * Math.sin(w * 2 - 0.8) * mv;
      },
    };
  };

  // ---------------------------------------------------------------- who wears which: the plan stays what it was (the moves, the falls, the skills
  // a foe may be given are keyed on it); only its body is another
  const FA = (X.FA = { hound: 'houndA', imp: 'impA', brute: 'bruteA', shaman: 'shamanA', drowned: 'drownedA' });
  X.PLANCOL.houndA = { skin: '#7c7064', sec: '#2a201a', rough: 1, blood: 0x6a0c0c, tex: 'skin' };
  X.PLANCOL.impA = { skin: '#90564a', sec: '#2a1512', rough: 1, blood: 0x5a0a08, tex: 'skin' };
  X.PLANCOL.bruteA = { skin: '#89836f', sec: '#4a382a', rough: 1, blood: 0x4a0a08, tex: 'skin' };
  X.PLANCOL.shamanA = { skin: '#84757f', sec: '#d6c6ab', rough: 1, blood: 0x3a0a14, tex: 'skin' };
  X.PLANCOL.drownedA = { skin: '#c0c7bd', sec: '#9c9c8b', rough: 0.5, blood: 0x2a4a40, tex: 'skin' };
  // (the same clay and bones for a field's own foes: nffoes_*.js. CUT, EYES: a kind of theirs is put in beside these)
  X.FLESH = { Flesh, carve, plain, skinAt, ao, lay, kit, side, way, Rig, Hide, where, aim, bend, two, goat, goatAt, twoAt, toes, hangOn, ear, rag, mix3, cross, unit, mad, lin, hung, hang, hitBy, dress, CUT, EYES, MADE };
  const bm0 = E.buildModel;
  E.buildModel = function (def, opts) {
    const look = def && !def.look && (!def.fieldFoe || def.plan === 'drowned') && SS() ? FA[def.plan] : null; // (a field's own foe of a plan above has a body of its own: fieldbody_*.js)
    if (look) {
      try {
        // (raw: nothing here is to be melted together. 2: only its materials are wanted, and it has not been cut yet)
        const m = bm0.call(this, Object.assign({}, def, { plan: look }), Object.assign({}, opts, { raw: opts && opts.raw && !MADE[def.plan] ? 2 : true }));
        if (m.M.faOrn) m.M.orn = m.M.faOrn; return m;
      } catch (e) { console.warn('foebody_a: ' + def.plan, e); }
    }
    return bm0.call(this, def, opts);
  };

  // What may be laid over a hide, on its bones, made ready before play (warmup.js asks): the rime of the frozen, frost, poison, the
  // outline of a hunted foe, the mark of 標的指定, the coats of the mythic kills. A shader is another one for a thing with bones
  const ws0 = E.warmSamples;
  E.warmSamples = function () {
    const g = ws0.apply(this, arguments);
    try {
      const VX = G.vfx || {}, rig = new Rig([{ at: [0, 0, 0] }], null), sp = speck(), St = (o) => new THREE.MeshStandardMaterial(Object.assign({ transparent: true, opacity: 0 }, o)), Ba = (o) => new THREE.MeshBasicMaterial(Object.assign({ fog: false }, o));
      const sil = Ba({ transparent: true, opacity: 0, depthWrite: false, depthFunc: THREE.GreaterDepth, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
      sil.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 tq = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + min(1.2, max(0.0, -mvPosition.z - 0.4)), 1.0); gl_Position.z = tq.z / tq.w * gl_Position.w; }'); }; sil.customProgramCacheKey = () => 'tmk-sil';
      const L = [Ba({ side: THREE.BackSide }), Ba({ side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false }), sil, St({ color: 0xa8802e, metalness: 1 }), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })];
      if (VX.rimeMat) L.push(VX.rimeMat); if (VX.coatMat) L.push(onBones(VX.coatMat.frost), onBones(VX.coatMat.poison));
      for (const m of L) { const h = new Hide(sp, m, rig); h.castShadow = false; g.add(h); }
    } catch (e) { console.warn('foebody_a: warm', e); }
    return g;
  };
})();
