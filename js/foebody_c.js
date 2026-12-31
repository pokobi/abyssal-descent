'use strict';
// The bodies of five of the common foes (their plans are enemies.js's), each carved once out of distance fields (gfx.js S) with a colour
// at every corner, and shared by every one of the kind:
//   ガーゴイル     a statue off a church's eaves, come down and flying: weathered limestone, soot run down it and moss where the rain sits, a
//                horn, an ear and the end of a wing broken off long ago, the wings' skin and fingers cut in the same stone
//   岩石ゴーレム   a landslide standing up: a few great split rocks with small ones wedged between them, the weight in the shoulders and
//                the fists, earth and roots in the joints, an ember of ore far down in the cleft of its breast
//   レイス        a rotten shroud with nobody in it: thin torn cloth coming undone into shreds toward the floor, a hood with only dark and
//                the edge of a jaw in it, long hands that are little more than bone
//   胞子キノコ        a grave-fungus on its own roots: a slack, rotting cap, wet gills, slime hung in strings off the rim, the mould's threads
//                over a split stalk; what it sees with cannot be said
//   スライム       a wet, clouded jelly: bright at its rim and dark in its depth, bones half eaten, bubbles; it sags, drips and trembles
// The corners' colours are light and dark and pattern, near grey: the colour of the kind and its variants (def.color) lies over them as
// it always has. What marks a variant is grown out of the surface of the body itself (marks, below), not hung on it.
// The joints keep the names and the places foemotion.js, foemoves*.js and the falls know them by. The poses read only what every screen
// has of a foe (atk, wind, how it moves).
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V;
  const GX = () => G.GFX, SS = () => G.GFX.S, PI = Math.PI;
  const { sin, cos, abs, min, max, hypot, floor, sqrt, exp } = Math;
  const sm = (k) => k * k * (3 - 2 * k), cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, k) => a + (b - a) * k, ss = (a, b, v) => sm(c01((v - a) / (b - a)));

  // ---------------------------------------------------------------- shapes made once (kept: a body's removal throws away its materials, never these)
  const GEO = {};
  const gk = (k, f) => GEO[k] || (GEO[k] = f());
  // the shapes of a kind, cut piece by piece (a generator, a yield between the pieces): all that is left at once when one is asked for,
  // or a little at a time ahead of it (E.cutBody, the end of this file)
  const CUT = {}, slow = (k, gen) => { const more = () => { const c = CUT[k] || (CUT[k] = gen()), r = c.next(); if (r.done) { GEO[k] = r.value; delete CUT[k]; } }, all = () => { while (!GEO[k]) more(); return GEO[k]; }; all.more = () => { if (GEO[k]) return false; more(); return true; }; return all; };
  // The start's warm-up asks every kind and variant for its materials only (raw: warmup.js enemyGroup, standIns): it gets one triangle for
  // every shape. The shapes are cut by W.later ('body ...', on the title, in the hall or behind an area's black), all the variants' marks with
  // them, so that nothing is left to cut in play
  let BLANK = null; const blank = () => BLANK || (BLANK = new Proxy({ g: (() => { const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), n)); g.userData.shared = true; return g; })() }, { get: (o) => o.g }));
  const shapes = (opts, f) => (opts && opts.raw ? blank() : f());
  const hsh = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vn = (x, y, z) => {
    const i = floor(x), j = floor(y), k = floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k);
    const a = lerp(lerp(hsh(i, j, k), hsh(i + 1, j, k), u), lerp(hsh(i, j + 1, k), hsh(i + 1, j + 1, k), u), v);
    const b = lerp(lerp(hsh(i, j, k + 1), hsh(i + 1, j, k + 1), u), lerp(hsh(i, j + 1, k + 1), hsh(i + 1, j + 1, k + 1), u), v);
    return lerp(a, b, w);
  };
  const lin = (v) => Math.pow(max(0, v), 2.2);
  const fbm = (x, y, z) => vn(x, y, z) * 0.55 + vn(x * 2.1 + 7.3, y * 2.1, z * 2.1) * 0.3 + vn(x * 4.3, y * 4.3 + 3.1, z * 4.3) * 0.15;
  // the colour of every corner (col(x, y, z, nx, ny, nz, out)), and the texture laid on from the side each triangle faces most (a corner
  // two such sides meet at is there twice: nothing is smeared between them)
  function dress(g, col, uvk) {
    const p = g.attributes.position.array, m = g.attributes.normal.array, n = p.length / 3, k = uvk || 3, o = [1, 1, 1], c = new Float32Array(n * 3), ix = g.index && g.index.array, nt = (ix ? ix.length : n) / 3;
    for (let i = 0; i < n * 3; i += 3) { col(p[i], p[i + 1], p[i + 2], m[i], m[i + 1], m[i + 2], o); c[i] = lin(o[0]); c[i + 1] = lin(o[1]); c[i + 2] = lin(o[2]); }
    const was = ix ? new Int32Array(n).fill(-1) : null, uv = ix ? Array(n * 2).fill(0) : new Float32Array(n * 2), add = [], twin = new Map();
    for (let t = 0; t < nt; t++) {
      let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { const v = ix ? ix[t * 3 + j] : t * 3 + j; x += m[v * 3]; y += m[v * 3 + 1]; z += m[v * 3 + 2]; }
      x = abs(x); y = abs(y); z = abs(z); const ax = x >= y && x >= z ? 0 : y >= z ? 1 : 2;
      for (let j = 0; j < 3; j++) {
        let v = ix ? ix[t * 3 + j] : t * 3 + j; const q = v * 3, U0 = (ax === 0 ? p[q + 2] : p[q]) * k, V0 = (ax === 1 ? p[q + 2] : p[q + 1]) * k;
        if (ix) { if (was[v] < 0) was[v] = ax; else if (was[v] !== ax) { const e = v * 3 + ax; let w = twin.get(e); if (w === undefined) { w = n + add.length; add.push(v); twin.set(e, w); } ix[t * 3 + j] = v = w; } }
        uv[v * 2] = U0; uv[v * 2 + 1] = V0;
      }
    }
    const more = (a) => { if (!add.length) return a; const b = new Float32Array((n + add.length) * 3); b.set(a); add.forEach((v, i) => { for (let j = 0; j < 3; j++) b[(n + i) * 3 + j] = a[v * 3 + j]; }); return b; };
    if (add.length) { g.setAttribute('position', new THREE.BufferAttribute(more(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(more(m), 3)); }
    g.setAttribute('uv', new THREE.BufferAttribute(ix ? Float32Array.from(uv) : uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(more(c), 3));
    return g;
  }
  // the surface of a distance field in shared corners, without its normals (gfx.js S.mesh's way: surface nets; the field is asked only
  // near the surface). The normals and the colours are asked for once the shape has been thinned
  function net(fn, b0, b1, cell) {
    const nx = Math.ceil((b1[0] - b0[0]) / cell) + 1, ny = Math.ceil((b1[1] - b0[1]) / cell) + 1, nz = Math.ceil((b1[2] - b0[2]) / cell) + 1, val = new Float32Array(nx * ny * nz), ic = 1 / cell;
    for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++, o += nx) {
      const y = b0[1] + j * cell, z = b0[2] + k * cell;
      for (let i = 0; i < nx;) { const v = fn(b0[0] + i * cell, y, z); val[o + i] = v; i++; for (let sk = floor((v < 0 ? -v : v) * 0.6 * ic - 2); sk > 0 && i < nx; sk--, i++) val[o + i] = v; }
    }
    const cx = nx - 1, cy = ny - 1, cz = nz - 1, vid = new Int32Array(cx * cy * cz).fill(-1), pos = [], idx = [], row = new Uint8Array(ny * nz);
    for (let r = 0, o = 0; r < row.length; r++) { let f = 0; for (const e = o + nx; o < e; o++) f |= val[o] < 0 ? 2 : 1; row[r] = f; }
    const EA = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3], EB = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7], c = new Float64Array(8), nxy = nx * ny;
    for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) {
      const r = k * ny + j; if ((row[r] | row[r + 1] | row[r + ny] | row[r + ny + 1]) !== 3) continue;
      for (let i = 0, o = r * nx; i < cx; i++, o++) {
        c[0] = val[o]; c[1] = val[o + 1]; c[2] = val[o + nx]; c[3] = val[o + nx + 1]; c[4] = val[o + nxy]; c[5] = val[o + nxy + 1]; c[6] = val[o + nxy + nx]; c[7] = val[o + nxy + nx + 1];
        let mask = 0; for (let q = 0; q < 8; q++) if (c[q] < 0) mask |= 1 << q; if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (let q = 0; q < 12; q++) { const a = EA[q], b = EB[q]; if (((mask >> a) & 1) === ((mask >> b) & 1)) continue; const t = c[a] / (c[a] - c[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++; }
        vid[(k * cy + j) * cx + i] = pos.length / 3; pos.push(b0[0] + (i + sx / n) * cell, b0[1] + (j + sy / n) * cell, b0[2] + (k + sz / n) * cell);
      }
    }
    const W = (i, j, k) => vid[(k * cy + j) * cx + i], quad = (a, b, c2, d, flip) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; if (!flip) idx.push(a, c2, b, a, d, c2); else idx.push(a, b, c2, a, c2, d); };
    for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) {
      const r = k * ny + j; if ((row[r] | row[r + 1] | row[r + ny]) !== 3) continue;
      for (let i = 0, o = r * nx; i < cx; i++, o++) {
        const in0 = val[o] < 0;
        if (j > 0 && k > 0 && in0 !== (val[o + 1] < 0)) quad(W(i, j - 1, k - 1), W(i, j, k - 1), W(i, j, k), W(i, j - 1, k), in0);
        if (i > 0 && k > 0 && in0 !== (val[o + nx] < 0)) quad(W(i - 1, j, k - 1), W(i, j, k - 1), W(i, j, k), W(i - 1, j, k), !in0);
        if (i > 0 && j > 0 && in0 !== (val[o + nxy] < 0)) quad(W(i - 1, j - 1, k), W(i, j - 1, k), W(i, j, k), W(i - 1, j, k), in0);
      }
    }
    return { pos, idx };
  }
  // a shape thinned to about `want` triangles: edges folded away where that moves the surface least (quadric errors, the cheapest first by
  // a rising limit). The flat goes, the ridges stay: a third of the triangles then show what all of them did
  function fold(q0, want) {
    const pos0 = q0.pos, idx0 = q0.idx, nt = idx0.length / 3, nv = pos0.length / 3; if (!want || nt <= want) return q0;
    const P = Float64Array.from(pos0), T = Int32Array.from(idx0), dead = new Uint8Array(nt), dirty = new Uint8Array(nt), err = new Float64Array(nt * 4), N = new Float64Array(nt * 3), Q = new Float64Array(nv * 10), ts = new Int32Array(nv), tc = new Int32Array(nv), bord = new Uint8Array(nv); let refs = [], live = nt;
    const O = [0, 0, 0];
    // the cost of making one corner of a and b, and where it would lie (O)
    const cost = (a, b) => {
      const A = a * 10, D = b * 10, q0 = Q[A] + Q[D], q1 = Q[A + 1] + Q[D + 1], q2 = Q[A + 2] + Q[D + 2], q3 = Q[A + 3] + Q[D + 3], q4 = Q[A + 4] + Q[D + 4], q5 = Q[A + 5] + Q[D + 5], q6 = Q[A + 6] + Q[D + 6], q7 = Q[A + 7] + Q[D + 7], q8 = Q[A + 8] + Q[D + 8], q9 = Q[A + 9] + Q[D + 9];
      const e = (x, y, z) => q0 * x * x + 2 * q1 * x * y + 2 * q2 * x * z + 2 * q3 * x + q4 * y * y + 2 * q5 * y * z + 2 * q6 * y + q7 * z * z + 2 * q8 * z + q9;
      const det = q0 * (q4 * q7 - q5 * q5) - q1 * (q1 * q7 - q5 * q2) + q2 * (q1 * q5 - q4 * q2), ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2;
      if (abs(det) > 1e-7) {
        const x = -(q3 * (q4 * q7 - q5 * q5) - q1 * (q6 * q7 - q5 * q8) + q2 * (q6 * q5 - q4 * q8)) / det, y = -(q0 * (q6 * q7 - q8 * q5) - q3 * (q1 * q7 - q5 * q2) + q2 * (q1 * q8 - q6 * q2)) / det, z = -(q0 * (q4 * q8 - q5 * q6) - q1 * (q1 * q8 - q6 * q2) + q3 * (q1 * q5 - q4 * q2)) / det, l2 = (ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2;
        if ((x - mx) ** 2 + (y - my) ** 2 + (z - mz) ** 2 < l2 * 0.6) { O[0] = x; O[1] = y; O[2] = z; return e(x, y, z) + l2 * 1e-5; }
      }
      const e1 = e(ax, ay, az), e2 = e(bx, by, bz), e3 = e(mx, my, mz); if (e3 <= e1 && e3 <= e2) { O[0] = mx; O[1] = my; O[2] = mz; return e3; } if (e1 <= e2) { O[0] = ax; O[1] = ay; O[2] = az; return e1; } O[0] = bx; O[1] = by; O[2] = bz; return e2;
    };
    const nrm = (t) => { const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = sqrt(x * x + y * y + z * z) || 1; N[t * 3] = x / l; N[t * 3 + 1] = y / l; N[t * 3 + 2] = z / l; };
    const errs = (t) => { let m = 1e9; for (let j = 0; j < 3; j++) { const v = cost(T[t * 3 + j], T[t * 3 + (j + 1) % 3]); err[t * 4 + j] = v; if (v < m) m = v; } err[t * 4 + 3] = m; };
    const link = () => { tc.fill(0); for (let t = 0; t < nt; t++) if (!dead[t]) for (let j = 0; j < 3; j++) tc[T[t * 3 + j]]++; let s = 0; for (let v = 0; v < nv; v++) { ts[v] = s; s += tc[v]; tc[v] = 0; } refs = new Array(s); for (let t = 0; t < nt; t++) if (!dead[t]) for (let j = 0; j < 3; j++) { const v = T[t * 3 + j]; refs[ts[v] + tc[v]++] = t * 3 + j; } };
    for (let t = 0; t < nt; t++) { nrm(t); const a = N[t * 3], b = N[t * 3 + 1], c = N[t * 3 + 2], p = T[t * 3] * 3, d = -(a * P[p] + b * P[p + 1] + c * P[p + 2]); for (let j = 0; j < 3; j++) { const q = T[t * 3 + j] * 10; Q[q] += a * a; Q[q + 1] += a * b; Q[q + 2] += a * c; Q[q + 3] += a * d; Q[q + 4] += b * b; Q[q + 5] += b * c; Q[q + 6] += b * d; Q[q + 7] += c * c; Q[q + 8] += c * d; Q[q + 9] += d * d; } }
    link();
    // (the open edges stay as they are)
    { const m = new Map(); for (let t = 0; t < nt; t++) for (let j = 0; j < 3; j++) { const a = T[t * 3 + j], b = T[t * 3 + (j + 1) % 3], k = a < b ? a * nv + b : b * nv + a; m.set(k, (m.get(k) || 0) + 1); } for (const [k, c] of m) if (c === 1) { bord[floor(k / nv)] = 1; bord[k % nv] = 1; } }
    for (let t = 0; t < nt; t++) errs(t);
    // would a face round v (but those that hold w too) turn over with v at O
    const turns = (v, w) => {
      for (let k = 0; k < tc[v]; k++) {
        const r = refs[ts[v] + k], t = (r / 3) | 0; if (dead[t]) continue; const s = r % 3, a = T[t * 3 + (s + 1) % 3], b = T[t * 3 + (s + 2) % 3]; if (a === w || b === w) continue;
        let ux = P[a * 3] - O[0], uy = P[a * 3 + 1] - O[1], uz = P[a * 3 + 2] - O[2], vx = P[b * 3] - O[0], vy = P[b * 3 + 1] - O[1], vz = P[b * 3 + 2] - O[2]; const lu = sqrt(ux * ux + uy * uy + uz * uz) || 1e-9, lv = sqrt(vx * vx + vy * vy + vz * vz) || 1e-9; ux /= lu; uy /= lu; uz /= lu; vx /= lv; vy /= lv; vz /= lv;
        if (abs(ux * vx + uy * vy + uz * vz) > 0.995) return true; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = sqrt(x * x + y * y + z * z) || 1; if ((x * N[t * 3] + y * N[t * 3 + 1] + z * N[t * 3 + 2]) / l < 0.25) return true;
      }
      return false;
    };
    // b becomes a: the faces that held both are gone, the others hold a
    const merge = (a, b) => { const s0 = refs.length; for (const [v, w] of [[a, b], [b, a]]) for (let k = 0, s1 = ts[v]; k < tc[v]; k++) { const r = refs[s1 + k], t = (r / 3) | 0; if (dead[t]) continue; const s = r % 3; if (T[t * 3 + (s + 1) % 3] === w || T[t * 3 + (s + 2) % 3] === w) { dead[t] = 1; live--; continue; } T[r] = a; dirty[t] = 1; nrm(t); errs(t); refs.push(r); } ts[a] = s0; tc[a] = refs.length - s0; };
    for (let it = 0; it < 60 && live > want; it++) {
      if (it && it % 4 === 0) link(); dirty.fill(0); const lim = 4e-9 * Math.pow(it + 3, 5.2);
      for (let t = 0; t < nt && live > want; t++) {
        if (dead[t] || dirty[t] || err[t * 4 + 3] > lim) continue;
        for (let j = 0; j < 3; j++) {
          if (err[t * 4 + j] > lim) continue; const a = T[t * 3 + j], b = T[t * 3 + (j + 1) % 3]; if (bord[a] || bord[b]) continue; cost(a, b); if (turns(a, b) || turns(b, a)) continue;
          P[a * 3] = O[0]; P[a * 3 + 1] = O[1]; P[a * 3 + 2] = O[2]; for (let k = 0; k < 10; k++) Q[a * 10 + k] += Q[b * 10 + k]; merge(a, b); break;
        }
      }
    }
    const map = new Int32Array(nv).fill(-1), pos = [], idx = []; for (let t = 0; t < nt; t++) if (!dead[t]) for (let j = 0; j < 3; j++) { const v = T[t * 3 + j]; if (map[v] < 0) { map[v] = pos.length / 3; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } idx.push(map[v]); }
    return { pos, idx };
  }
  const solid = (q) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.pos, 3)); g.setIndex(q.idx); return g; };
  // a distance field made into a shape of `want` triangles, its normals the field's own, a colour at each corner
  // (ao: how far out the dark of its hollows is felt for. A generator, as the bodies are: the three steps of it are pieces of their own)
  function* sculpt(fn, b0, b1, cell, col, uvk, want, ao) {
    const raw = net(fn, b0, b1, cell); yield; const q = fold(raw, want); yield; const g = solid(q), P = q.pos, n = new Float32Array(P.length), e = cell * 0.5;
    for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2], a = fn(x + e, y, z) - fn(x - e, y, z), b = fn(x, y + e, z) - fn(x, y - e, z), c = fn(x, y, z + e) - fn(x, y, z - e), l = sqrt(a * a + b * b + c * c) || 1; n[i] = a / l; n[i + 1] = b / l; n[i + 2] = c / l; }
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); dress(g, col, uvk);
    if (ao) { const C = g.attributes.color.array, p = g.attributes.position.array, m = g.attributes.normal.array; for (let i = 0; i < p.length; i += 3) { const k = 0.3 + 0.7 * min(1, max(0, fn(p[i] + m[i] * ao, p[i + 1] + m[i + 1] * ao, p[i + 2] + m[i + 2] * ao) / ao) * 1.12); C[i] *= k; C[i + 1] *= k; C[i + 2] *= k; } }
    return g;
  }
  // the same shape as split stone: each face lies flat and its edges are sharp (faces that meet at less than the angle of cosine `edge` run on
  // into each other), and each face has a light of its own, by `tone`; edges that stand out are worn pale and what lies in
  // between is dark with dirt, by `wear`. The smooth one is kept beside it for what is grown over it (marks)
  function hewn(g, uvk, edge, tone, wear) {
    const p = g.attributes.position.array, c = g.attributes.color.array, ix = g.index.array, n = ix.length, nv = p.length / 3, k = uvk || 3, same = new Map(), id = new Int32Array(nv), F = new Float32Array(n), W = new Float32Array(n / 3);
    for (let i = 0; i < nv; i++) { const q = p[i * 3] + '|' + p[i * 3 + 1] + '|' + p[i * 3 + 2], w = same.get(q); if (w === undefined) { same.set(q, i); id[i] = i; } else id[i] = w; }
    const at = new Int32Array(nv + 1), of = new Int32Array(n); for (let i = 0; i < n; i++) at[id[ix[i]] + 1]++; for (let i = 0; i < nv; i++) at[i + 1] += at[i]; const fill = at.slice(); for (let i = 0; i < n; i++) of[fill[id[ix[i]]]++] = (i / 3) | 0;
    for (let t = 0; t < n; t += 3) { const a = ix[t] * 3, b = ix[t + 1] * 3, d = ix[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = sqrt(x * x + y * y + z * z) || 1; F[t] = x / l; F[t + 1] = y / l; F[t + 2] = z / l; W[t / 3] = l; }
    const E = new Float32Array(nv); for (let i = 0; i < nv; i++) if (id[i] === i) {
      let x = 0, y = 0, z = 0, a = 0, b = 0, d = 0; for (let e = at[i]; e < at[i + 1]; e++) { const f = of[e], h = f * 3; x += F[h] * W[f]; y += F[h + 1] * W[f]; z += F[h + 2] * W[f]; for (let j = 0; j < 3; j++) { const q = ix[h + j] * 3; a += p[q] - p[i * 3]; b += p[q + 1] - p[i * 3 + 1]; d += p[q + 2] - p[i * 3 + 2]; } }
      const l = (sqrt(x * x + y * y + z * z) || 1) * (sqrt(a * a + b * b + d * d) + 0.25 * sqrt(W[of[at[i]]] || 0) * (at[i + 1] - at[i]) || 1), c1 = -(a * x + b * y + d * z) / l; E[i] = 1 + wear * (c1 > 0 ? c01(c1 * 1.7 - 0.12) : -1.1 * c01(-c1 * 1.7 - 0.12));
    }
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), T = new Float32Array(n * 2);
    for (let t = 0; t < n; t += 3) {
      const fx = F[t], fy = F[t + 1], fz = F[t + 2], X = abs(fx), Y = abs(fy), Z = abs(fz), ax = X >= Y && X >= Z ? 0 : Y >= Z ? 1 : 2, m = 1 + tone * (hsh(Math.round(fx * 2.4), Math.round(fy * 2.4), Math.round(fz * 2.4)) - 0.5);
      for (let j = 0; j < 3; j++) {
        const v = ix[t + j], w = id[v], o = (t + j) * 3; let x = 0, y = 0, z = 0; for (let e = at[w]; e < at[w + 1]; e++) { const f = of[e], h = f * 3; if (F[h] * fx + F[h + 1] * fy + F[h + 2] * fz > edge) { x += F[h] * W[f]; y += F[h + 1] * W[f]; z += F[h + 2] * W[f]; } }
        const l = sqrt(x * x + y * y + z * z) || 1; N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l; for (let q = 0; q < 3; q++) { P[o + q] = p[v * 3 + q]; C[o + q] = c[v * 3 + q] * m * E[w]; } T[(t + j) * 2] = (ax === 0 ? P[o + 2] : P[o]) * k; T[(t + j) * 2 + 1] = (ax === 1 ? P[o + 2] : P[o + 1]) * k;
      }
    }
    const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(N, 3)); r.setAttribute('uv', new THREE.BufferAttribute(T, 2)); r.setAttribute('color', new THREE.BufferAttribute(C, 3)); SOFT.set(r, g); return r;
  }
  const SOFT = new WeakMap(), soft = (g) => SOFT.get(g) || g, alsoSoft = (r, g) => { SOFT.set(r, soft(g)); return r; };
  const thinned = (g0, want) => { const g = solid(fold({ pos: Array.from(g0.attributes.position.array), idx: Array.from(g0.index.array) }, want)); g.computeVertexNormals(); return g; };
  const paint = (g0, col, uvk) => { const g = g0.index ? g0.toNonIndexed() : g0; if (!g.attributes.normal) g.computeVertexNormals(); return dress(g, col, uvk); };
  const flat = (r, g, b) => (x, y, z, nx, ny, nz, o) => { o[0] = r; o[1] = g; o[2] = b; };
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
    for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); nr.setX(i, -nr.getX(i)); }
    for (const a of A) { const s = a.itemSize, arr = a.array; for (let t = 0; t < a.count; t += 3) for (let c = 0; c < s; c++) { const q = arr[(t + 1) * s + c]; arr[(t + 1) * s + c] = arr[(t + 2) * s + c]; arr[(t + 2) * s + c] = q; } }
    g.computeBoundingSphere(); return g;
  }
  // a shape made at its true size, to be worn at the scale (sx, sy, sz) its joint has always been given
  function unscale(g, sx, sy, sz) {
    const p = g.attributes.position, nr = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i) / sx, p.getY(i) / sy, p.getZ(i) / sz); const a = nr.getX(i) * sx, b = nr.getY(i) * sy, c = nr.getZ(i) * sz, l = hypot(a, b, c) || 1; nr.setXYZ(i, a / l, b / l, c / l); }
    g.computeBoundingSphere(); return g;
  }
  // a plate: P(u, v, side) gives the point of its upper (1) or under (-1) face, u and v 0..1; its edges are closed
  function plate(nu, nv, P) {
    const pos = [], idx = [], N = (nu + 1) * (nv + 1), at = (i, j, s) => (s > 0 ? 0 : N) + j * (nu + 1) + i;
    for (const s of [1, -1]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = P(i / nu, j / nv, s); pos.push(q[0], q[1], q[2]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { idx.push(at(i, j, 1), at(i + 1, j, 1), at(i + 1, j + 1, 1), at(i, j, 1), at(i + 1, j + 1, 1), at(i, j + 1, 1)); idx.push(at(i, j, -1), at(i + 1, j + 1, -1), at(i + 1, j, -1), at(i, j, -1), at(i, j + 1, -1), at(i + 1, j + 1, -1)); }
    const wall = (a, b) => idx.push(at(a[0], a[1], 1), at(a[0], a[1], -1), at(b[0], b[1], -1), at(a[0], a[1], 1), at(b[0], b[1], -1), at(b[0], b[1], 1));
    for (let i = 0; i < nu; i++) { wall([i + 1, 0], [i, 0]); wall([i, nv], [i + 1, nv]); }
    for (let j = 0; j < nv; j++) { wall([0, j], [0, j + 1]); wall([nu, j + 1], [nu, j]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // a rod of any path, its thickness r(u); a / b: flattened across
  function rod(pts, r, n, rs, fl) {
    const cv = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))), g = new THREE.TubeGeometry(cv, n, 1, rs, false), p = g.attributes.position, q = V();
    for (let i = 0; i <= n; i++) { const u = i / n, k = max(0.0004, r(u)); cv.getPointAt(u, q); for (let j = 0; j <= rs; j++) { const o = i * (rs + 1) + j; p.setXYZ(o, q.x + (p.getX(o) - q.x) * k, q.y + (p.getY(o) - q.y) * k * (fl || 1), q.z + (p.getZ(o) - q.z) * k); } }
    g.computeVertexNormals(); return g;
  }
  const put = (parent, geo, mat, x, y, z, rx, ry, rz, s) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); if (s) { if (Array.isArray(s)) m.scale.set(s[0], s[1], s[2]); else m.scale.setScalar(s); } m.castShadow = true; parent.add(m); return m; };
  const still = (m) => { m.userData.still = true; return m; }; // (casts no shadow: it lies in the shadow of the rest)
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  // the body's own material: the colour it was given stays (kind, variant, ally), the corners' light and dark over it, one of gfx.js's surfaces under
  // ('-' after its name: its relief alone, not its picture)
  function coat(mat, texName, o) {
    const bare = !!texName && texName.endsWith('-'), t = texName && GX().tex ? GX().tex(bare ? texName.slice(0, -1) : texName) : null;
    mat.vertexColors = true; Object.assign(mat, o || {});
    mat.map = t && !bare ? t.map : null; mat.normalMap = t ? t.normalMap : null; mat.roughnessMap = t ? t.orm : null; mat.aoMap = t ? t.orm : null;
    mat.needsUpdate = true; return mat;
  }
  // the worn nap of a surface (cloth, weathered stone): along its outline it takes up more of whatever light falls on it, so that a dark body
  // stands off a dark place. It gives no light of its own: in the pitch dark it is as dark as the rest. k: how much of it
  const RIM_F = '#include <opaque_fragment>\n  { float rn = pow(1.0 - clamp(abs(dot(geometryNormal, geometryViewDir)), 0.0, 1.0), 2.2); vec3 rl = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.004)); gl_FragColor.rgb += min(rl, vec3(1.4)) * uRim * rn; }\n';
  function nap(m, k) {
    const el = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile'), was = m.onBeforeCompile, c = m.color, l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11, tint = { value: new THREE.Color(lerp(c.r, l, 0.62), lerp(c.g, l, 0.62), lerp(c.b, l, 0.62)).multiplyScalar(k / max(l, 0.02)) };
    m.onBeforeCompile = (sh, r) => { if (el) was(sh, r); sh.uniforms.uRim = tint; sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', RIM_F); };
    m.customProgramCacheKey = () => (el ? 'fbNapEl' : 'fbNap'); return m;
  }
  // the light in an eye: small and dull where there is light to see the body by, but where next to none falls on it, it shines (dark: how
  // many times over), and from further off than a few steps it is drawn a little larger (grow, in metres at 9 m), so that a point of light
  // is still a point of light at 15 m
  const GAZE_V = '#include <begin_vertex>\n  { float gd = length((modelViewMatrix * vec4(transformed, 1.0)).xyz); transformed += normalize(normal) * uGrow * smoothstep(2.5, 9.0, gd) * (min(gd, 20.0) / 9.0) / max(length(modelMatrix[0].xyz), 0.001); }\n';
  const GAZE_F = '#include <opaque_fragment>\n  { vec3 gl = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(diffuseColor.rgb, vec3(0.004)); gl_FragColor.rgb += totalEmissiveRadiance * uDark * (1.0 - smoothstep(0.05, 0.4, dot(gl, vec3(0.2126, 0.7152, 0.0722)))); }\n';
  function gaze(m, lit, dark, grow) {
    const k = { value: dark / lit - 1 }, w = { value: grow }; m.emissiveIntensity = lit; m.vertexColors = true; m.color.setRGB(0.014, 0.014, 0.014);
    m.onBeforeCompile = (sh) => { sh.uniforms.uDark = k; sh.uniforms.uGrow = w; sh.vertexShader = 'uniform float uGrow;\n' + sh.vertexShader.replace('#include <begin_vertex>', GAZE_V); sh.fragmentShader = 'uniform float uDark;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor;').replace('#include <opaque_fragment>', GAZE_F); };
    m.customProgramCacheKey = () => 'fbGaze'; return m;
  }
  // what a shot hits: [joint, x, y, z, radius as it is in the world (enemies.js gives each 1.15 more), head?]. They follow the outline: none
  // stands more than a hand out of it, and they leave out only what is thin (rags, drops, the edge of a wing)
  const balls = (L) => L.map(([n, x, y, z, r, head]) => ({ n, r: r / 1.15, part: head ? 'head' : 'body', o: V(x, y, z) }));
  const mkMat = (M, o, texName) => { const m = coat(new THREE.MeshStandardMaterial({ roughness: 0.9 }), texName, o); M.all.push(m); return m; };
  // a time step from the model's own clock (animate is given no dt): 0 when the clock jumps (the codex, the fuse's trial poses)
  const clock = (st, t) => { const d = t - (st.t0 ?? t); st.t0 = t; return d > 0 && d < 0.1 ? d : 0; };
  const named = (Gm) => { for (const k in Gm) { const g = Gm[k]; if (g && g.isBufferGeometry) { g.name = k; g.userData.shared = true; } } return Gm; };
  // a turned frame: the nine numbers that take a point into it
  const turn = (rx, ry, rz) => { const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).elements; return [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]]; };
  const tell = (S, x, y, z, cx, cy, cz, R, a, b, c) => { x -= cx; y -= cy; z -= cz; return S.ell(R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z, 0, 0, 0, a, b, c); };

  // ---------------------------------------------------------------- what marks a variant, grown out of the body's own surface
  // the corner of a shape nearest a point: where it is, which way it faces
  function near(g, x, y, z) {
    g = soft(g); const p = g.attributes.position.array, n = g.attributes.normal.array; let b = 1e9, k = 0;
    for (let i = 0; i < p.length; i += 3) { const a = p[i] - x, c = p[i + 1] - y, d = p[i + 2] - z, e = a * a + c * c + d * d; if (e < b) { b = e; k = i; } }
    return { p: V(p[k], p[k + 1], p[k + 2]), n: V(n[k], n[k + 1], n[k + 2]) };
  }
  const UP = V(0, 1, 0), M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), Q5 = new THREE.Quaternion();
  // a shape standing up (+y, its root at the origin) set on the surface at a, leaning toward t (a vector) by k
  function stand(g, a, s, spin, t, k, sink) {
    const d = a.n.clone(); if (t) d.lerp(t, k).normalize(); Q4.setFromUnitVectors(UP, d); Q5.setFromAxisAngle(UP, spin || 0); Q4.multiply(Q5);
    M4.compose(a.p.clone().addScaledVector(d, -(sink === undefined ? 0.012 : sink)), Q4, V(s, s, s)); return g.clone().applyMatrix4(M4);
  }
  // a crystal: six-sided, its shoulders uneven, one point
  function shard(h, r, seed) {
    const P = [], R = [[0, 0.8], [0.62, 1.0], [1, 0]], q = (i, j) => { if (i === 2) return [r * 0.25 * (hsh(seed, 3, 1) - 0.5), h, r * 0.25 * (hsh(seed, 4, 1) - 0.5)]; const a = (j % 6) / 6 * PI * 2 + 0.2 * hsh(seed, j % 6, 2), k = r * R[i][1] * (0.82 + 0.36 * hsh(seed, j % 6, 5)); return [cos(a) * k, h * (R[i][0] + (i ? 0.2 * (hsh(seed, j % 6, 7) - 0.5) : 0)), sin(a) * k]; };
    for (let j = 0; j < 6; j++) { const a = q(0, j), b = q(0, j + 1), c = q(1, j), d = q(1, j + 1), e = q(2, 0); P.push(...a, ...c, ...b, ...b, ...c, ...d, ...c, ...e, ...d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
  }
  // a thorn, a horn: along +y, bent forward (+z) by b, n steps, ringed where it is old
  const thorn = (h, r, b, n, rings, rs) => rod([[0, 0, 0], [0, h * 0.36, b * 0.12], [0, h * 0.7, b * 0.45], [0, h, b]], (u) => r * (1 - u) ** 0.8 * (1 + (rings ? 0.13 * abs(sin(u * rings * PI)) : 0)), n || 4, rs || 5);
  // a seam over the surface through these points: a flat strip that lies on it, w wide (narrow at its ends), lifted by l
  function seam(g, pts, w, l, n, jag, seed) {
    const cv = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))), P = [], N = [], Q = []; n = n || 14;
    for (let i = 0; i <= n; i++) { const q = cv.getPoint(i / n), j = jag * (hsh(i, seed, 1) - 0.5) * (i && i < n ? 1 : 0); q.x += j; q.y += jag * (hsh(i, seed, 2) - 0.5); q.z += jag * (hsh(i, seed, 3) - 0.5); Q.push(near(g, q.x, q.y, q.z)); }
    const side = (i) => { const a = Q[max(0, i - 1)].p, b = Q[min(n, i + 1)].p, t = b.clone().sub(a), s = t.cross(Q[i].n).normalize(), k = w * min(1, 0.15 + 2.4 * min(i / n, 1 - i / n)) * (0.65 + 0.7 * hsh(i, seed, 4)); return [Q[i].p.clone().addScaledVector(s, k).addScaledVector(Q[i].n, l), Q[i].p.clone().addScaledVector(s, -k).addScaledVector(Q[i].n, l)]; };
    for (let i = 0; i < n; i++) { const a = side(i), b = side(i + 1), A = Q[i].n, C = Q[i + 1].n; for (const [p, m] of [[a[0], A], [b[0], C], [a[1], A], [a[1], A], [b[0], C], [b[1], C]]) { P.push(p.x, p.y, p.z); N.push(m.x, m.y, m.z); } }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return o;
  }
  // a crust over part of the body: its own skin where k(x, y, z, nx, ny, nz) > 0, lifted by l times that
  // (no more than `most` triangles of it: where it is thinnest it is left out first)
  function crust(g, k, l, most) {
    g = soft(g); const ix = g.index ? g.index.array : null, p = g.attributes.position.array, n = g.attributes.normal.array, m = ix ? ix.length : p.length / 3, P = [], N = [], K = new Float32Array(p.length / 3);
    for (let i = 0; i < K.length; i++) K[i] = k(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], n[i * 3], n[i * 3 + 1], n[i * 3 + 2]);
    const top = (t) => max(K[ix ? ix[t] : t], K[ix ? ix[t + 1] : t + 1], K[ix ? ix[t + 2] : t + 2]), A = []; for (let t = 0; t < m; t += 3) { const v = top(t); if (v > 0) A.push(v); }
    const lim = most || 750; if (A.length > lim) { A.sort((a, b) => b - a); const c = A[lim]; for (let i = 0; i < K.length; i++) K[i] -= c; }
    for (let t = 0; t < m; t += 3) { const v = [0, 1, 2].map((j) => (ix ? ix[t + j] : t + j)); if (K[v[0]] <= 0 && K[v[1]] <= 0 && K[v[2]] <= 0) continue; for (const i of v) { const h = l * (K[i] > 0 ? 0.25 + min(1, K[i]) : -0.6); P.push(p[i * 3] + n[i * 3] * h, p[i * 3 + 1] + n[i * 3 + 1] * h, p[i * 3 + 2] + n[i * 3 + 2] * h); N.push(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]); } }
    if (!P.length) return null; const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return o;
  }
  const thin = (g, keep, seed) => { if (!g) return null; const T = g.attributes.position.count / 3, P = [], N = []; for (let t = 0; t < T; t++) if (hsh(t, seed, 9) < keep) for (let j = 0; j < 9; j++) { P.push(g.attributes.position.array[t * 9 + j]); N.push(g.attributes.normal.array[t * 9 + j]); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return o; };
  const tone = (g, r, gg, b, j) => (g ? paint(g, (x, y, z, nx, ny, nz, o) => { const k = 1 + (vn(x * 40, y * 40, z * 40) - 0.5) * (j === undefined ? 0.5 : j); o[0] = r * k; o[1] = gg * k; o[2] = b * k; }, 4) : null);
  // The marks of a kind. T: { back, head (the shapes they grow out of), spine: points down its back, side: [shoulders, flanks], horns: paths
  // of a pair of horns with their thickness, seams: paths over the body for what glows in its cracks, s: how large, un: the scale its joint is worn at,
  // lift: how far up that joint puts it }. Gives { back: { orn, dark }, head: { orn, dark } }, each one shape at most
  const pick = (L, i) => L[i % L.length];
  const GROW = {
    // 古き: a pair of old ringed horns; its back overgrown, grey-green, with scars in it
    horns(T, s) {
      const mossy = tone(crust(T.back, (x, y, z, nx, ny, nz) => (ny - 0.15) * 2.2 + (fbm(x * 7 / s, y * 7 / s, z * 7 / s) - 0.62) * 5, 0.022 * s), 0.95, 1.25, 0.62, 0.9);
      const tufts = T.spine.concat(T.side).map((p, i) => { const a = near(T.back, p[0], p[1], p[2]); return cmerge([0, 1, 2, 3].map((j) => stand(thorn((0.05 + 0.05 * hsh(i, j, 3)) * s, 0.006 * s, 0.035 * s, 3, 0, 3), a, 1, j * 1.7 + i, V((hsh(i, j, 5) - 0.5) * 2, 0.2, (hsh(i, j, 6) - 0.5) * 2), 0.45, 0.004))); });
      return { back: { orn: cmerge([mossy, tone(cmerge(tufts), 0.85, 1.05, 0.55)]) }, head: { orn: tone(cmerge(T.horns.flatMap((h) => [rod(h.p, (u) => h.r * (1 - u * 0.92) * (1 + 0.1 * abs(sin(u * 26))), 14, 7)])), 1.5, 1.4, 1.25, 0.6) } };
    },
    // 炎獄: its back split along the spine and glowing down in the split, the lips of it burnt black
    ember(T, s) {
      const L = T.seams, hot = L.map((p, i) => seam(T.back, p, 0.0085 * s, 0.006 * s, 16, 0.02 * s, i + 1)), burnt = L.map((p, i) => seam(T.back, p, 0.034 * s, 0.0035 * s, 16, 0.02 * s, i + 1));
      return { back: { orn: cmerge(hot), dark: tone(cmerge(burnt.concat([thin(crust(T.back, (x, y, z, nx, ny, nz) => { let d = 9; for (const l of L) for (const q of l) d = min(d, hypot(x - q[0], y - q[1], z - q[2])); return 1.1 - d / (0.075 * s) + (vn(x * 30 / s, y * 30 / s, z * 30 / s) - 0.5) * 1.6; }, 0.006 * s), 0.8, 3)])), 1, 1, 1) }, head: {} };
    },
    // 氷結: hoarfrost over what faces up, clusters of ice standing out of the shoulders and the spine
    ice(T, s) {
      const L = T.spine.concat(T.side), sh = L.flatMap((p, i) => { const a = near(T.back, p[0], p[1], p[2]); return [0, 1, 2].map((j) => stand(shard((j ? 0.07 : 0.15) * s * (0.7 + 0.7 * hsh(i, j, 11)), (j ? 0.014 : 0.022) * s, i * 4 + j), a, 1, i + j, V((hsh(i, j, 12) - 0.5) * 1.8, 0.7, -0.4 + (hsh(i, j, 13) - 0.5) * 1.4), j ? 0.55 : 0.35, 0.015 * s)); });
      const rime = (g, u, m) => tone(crust(g, (x, y, z, nx, ny, nz) => (ny - 0.2) * 2 + (vn(x * 18 / s, y * 18 / s, z * 18 / s) - 0.62) * 3.4 + (m ? m(x, y, z) : 0), u), 1.65, 1.6, 1.5, 0.4);
      return { back: { orn: cmerge([tone(cmerge(sh), 1.1, 1.1, 1.1, 0.5), rime(T.back, 0.012 * s)]) }, head: { orn: rime(T.head, 0.008 * s) } };
    },
    // 猛毒: boils that have come up under its skin, some of them ripe, and short barbs between them
    spikes(T, s) {
      const L = T.spine.concat(T.side), boil = L.flatMap((p, i) => { const a = near(T.back, p[0], p[1], p[2]); return [0, 1, 2].map((j) => { const r = (j ? 0.024 : 0.044) * s * (0.75 + 0.5 * hsh(i, j, 21)), b = near(T.back, a.p.x + (j ? (hsh(i, j, 22) - 0.5) * 0.14 * s : 0), a.p.y + (j ? (hsh(i, j, 23) - 0.5) * 0.12 * s : 0), a.p.z + (j ? (hsh(i, j, 24) - 0.5) * 0.14 * s : 0)), g = new THREE.SphereGeometry(r, 8, 6); g.scale(1, 0.78, 1); const q = paint((g.index ? g.toNonIndexed() : g), (x, y, z, nx, ny, nz, o) => { const k = c01((y / r - 0.25) * 1.6); o[0] = lerp(0.95, 1.9, k); o[1] = lerp(0.8, 1.7, k); o[2] = lerp(0.75, 1.0, k); }, 4); return stand(q, b, 1, 0, null, 0, r * 0.25); }); });
      const barb = L.flatMap((p, i) => [0, 1].map((j) => { const a = near(T.back, p[0] + (hsh(i, j, 25) - 0.5) * 0.16 * s, p[1] + 0.03 * s, p[2] + (hsh(i, j, 26) - 0.5) * 0.1 * s); return stand(thorn((0.08 + 0.05 * hsh(i, j, 27)) * s, 0.013 * s, 0.03 * s, 3, 0, 4), a, 1, i * 2 + j, V(0, 0.2, -1), 0.3, 0.01 * s); }));
      return { back: { orn: cmerge(boil.concat([tone(cmerge(barb), 0.6, 0.62, 0.55)])) }, head: {} };
    },
    // 雷鳴: struck once: the branching burn of it down its back, still live in the middle
    sparks(T, s) {
      const live = [], burnt = [];
      T.seams.forEach((p, i) => {
        live.push(seam(T.back, p, 0.0055 * s, 0.006 * s, 18, 0.045 * s, i + 7)); burnt.push(seam(T.back, p, 0.02 * s, 0.0035 * s, 18, 0.045 * s, i + 7));
        for (let j = 0; j < 4; j++) { const a = p[1 + (j % (p.length - 1))], e = hsh(i, j, 31) * 6.28, l = (0.09 + 0.09 * hsh(i, j, 32)) * s, q = [a, [a[0] + cos(e) * l * 0.5, a[1] + sin(e) * l * 0.4, a[2] + 0.02 * s], [a[0] + cos(e + 0.5) * l, a[1] + sin(e + 0.4) * l * 0.9, a[2]]]; live.push(seam(T.back, q, 0.0035 * s, 0.006 * s, 6, 0.025 * s, i * 5 + j)); burnt.push(seam(T.back, q, 0.012 * s, 0.0035 * s, 6, 0.025 * s, i * 5 + j)); }
      });
      return { back: { orn: cmerge(live), dark: tone(cmerge(burnt), 1.2, 1.1, 1.1) }, head: {} };
    },
    // 影の: its outline coming undone: shreds of the dark drawn off its back and shoulders, trailing behind it
    wisps(T, s) {
      const L = T.spine.concat(T.side), f = L.flatMap((p, i) => [0, 1, 2].map((j) => {
        const a = near(T.back, p[0] + (hsh(i, j, 41) - 0.5) * 0.12 * s, p[1] + (hsh(i, j, 42) - 0.5) * 0.1 * s, p[2]), h = (0.16 + 0.2 * hsh(i, j, 43)) * s, w = (0.02 + 0.022 * hsh(i, j, 44)) * s, c = (hsh(i, j, 45) - 0.5) * 0.16 * s;
        return stand(rod([[0, 0, 0], [c * 0.4, h * 0.3, 0], [-c * 0.5, h * 0.65, -h * 0.12], [c, h, -h * 0.3]], (u) => w * (1 - u) ** 1.2 * (1 + 0.5 * sin(u * 9 + i + j)), 7, 4, 0.35), a, 1, i * 1.3 + j * 2.1, V((hsh(i, j, 46) - 0.5) * 0.8, 0.55, -1), 0.6, 0.012 * s);
      }));
      return { back: { orn: tone(cmerge(f), 0.8, 0.75, 0.9, 0.6) }, head: {} };
    },
    // 水禍の: it never dries: runnels down it from the spine, drops hanging where they end
    drops(T, s) {
      const run = [], bead = [];
      T.spine.concat(T.side).forEach((p, i) => [0, 1].forEach((j) => {
        const x = p[0] + (j ? 1 : -1) * (0.05 + 0.07 * hsh(i, j, 51)) * s, q = [0, 1, 2, 3].map((k) => [x + (hsh(i, k, 52) - 0.5) * 0.04 * s, p[1] - k * 0.085 * s, p[2] + (hsh(i, k, 53) - 0.5) * 0.05 * s]); run.push(seam(T.back, q, 0.011 * s, 0.005 * s, 7, 0.01 * s, i * 2 + j));
        for (const k of [1, 3]) { const a = near(T.back, q[k][0], q[k][1], q[k][2]), g = new THREE.SphereGeometry((k > 1 ? 0.02 : 0.013) * s, 6, 4); g.scale(0.85, 1.35, 0.85); g.translate(a.p.x + a.n.x * 0.008 * s, a.p.y - 0.012 * s, a.p.z + a.n.z * 0.008 * s); bead.push(g.toNonIndexed()); }
      }));
      return { back: { orn: tone(cmerge(run.concat(bead)), 1.5, 1.5, 1.5, 0.2) }, head: {} };
    },
    // 骨の: bones that were in it when it was made have worked out through it: ribs along the spine, a plate over each shoulder
    bones(T, s) {
      const rib = T.spine.flatMap((p, i) => [-1, 1].map((d) => { const a = near(T.back, p[0] + d * 0.045 * s, p[1], p[2]), h = (0.17 + 0.05 * hsh(i, 1, 61)) * s; return stand(rod([[0, 0, 0], [0, h * 0.5, h * 0.06], [0, h * 0.95, h * 0.42], [0, h * 0.95, h * 0.85]], (u) => 0.0125 * s * (1 - u * 0.75), 7, 5, 1.5), a, 1, d > 0 ? PI / 2 + 0.3 : -PI / 2 - 0.3, V(d * 0.5, 0.4, -0.5), 0.35, 0.02 * s); }));
      const plates = T.side.map((p, i) => crust(T.back, (x, y, z, nx, ny, nz) => 1.15 - hypot((x - p[0]) / 0.085, (y - p[1]) / 0.1, (z - p[2]) / 0.085) / s + 0.35 * (vn(x * 26 / s, y * 26 / s, z * 26 / s) - 0.5), 0.022 * s));
      const brow = crust(T.head, (x, y, z, nx, ny, nz) => (T.mask ? T.mask(x, y, z, nx, ny, nz) : -1), 0.014 * s);
      const old = (g, k) => (g ? paint(g, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 24 / s, y * 24 / s, z * 24 / s), d = k * (1.25 - 0.55 * n - 0.25 * max(0, -ny)); o[0] = d; o[1] = d * 0.96; o[2] = d * 0.84; }, 6) : null);
      return { back: { orn: cmerge([old(cmerge(rib), 1.1), plates.some(Boolean) ? old(cmerge(plates), 1.0) : null]) }, head: { orn: old(brow, 1.05) } };
    },
    // 水晶の: crystals that broke out from within, great and small, their feet deep in it
    crystal(T, s) {
      const L = T.spine.concat(T.side), sh = L.flatMap((p, i) => { const a = near(T.back, p[0], p[1], p[2]), n = i % 2 ? 3 : 4; return Array.from({ length: n }, (_, j) => stand(shard((j ? 0.1 : 0.24) * s * (0.7 + 0.6 * hsh(i, j, 71)), (j ? 0.021 : 0.038) * s, 50 + i * 4 + j), a, 1, i + j * 2, V((hsh(i, j, 72) - 0.5) * 2.2, 0.5, (hsh(i, j, 73) - 0.5) * 2), j ? 0.6 : 0.25, 0.03 * s)); });
      return { back: { orn: tone(cmerge(sh), 1.15, 1.15, 1.2, 0.7) }, head: {} };
    },
    // 深淵の: black thorns bristling out of its back, and in the seams between them something dark red
    abyss(T, s) {
      const L = T.spine.concat(T.side), th = L.flatMap((p, i) => [0, 1, 2].map((j) => { const a = near(T.back, p[0] + (j ? (hsh(i, j, 81) - 0.5) * 0.14 * s : 0), p[1] + (j ? (hsh(i, j, 82) - 0.5) * 0.1 * s : 0), p[2]); return stand(thorn((j ? 0.13 : 0.26) * s * (0.75 + 0.5 * hsh(i, j, 83)), (j ? 0.016 : 0.024) * s, -0.08 * s, 5, 0, 5), a, 1, 0, V((hsh(i, j, 84) - 0.5) * 1.2, 0.6, -0.9), 0.4, 0.02 * s); }));
      return { back: { orn: cmerge(T.seams.map((p, i) => seam(T.back, p, 0.0095 * s, 0.006 * s, 16, 0.03 * s, i + 21))), dark: tone(cmerge(th), 1.1, 1.0, 1.1) }, head: { dark: tone(cmerge(T.horns.map((h) => rod(h.p, (u) => h.r * 0.8 * (1 - u * 0.95), 10, 6))), 1.2, 1.05, 1.1) } };
    },
  };
  // the marks of this one put on (back, head: its joints); M.orn is kept from enemies.js, which would hang its own on it
  const grown = (plan, T, kind) => gk('mark|' + plan + '|' + kind, () => { const t = T(), q = GROW[kind](t, t.s || 1); if (t.un) for (const p of [q.back, q.head]) for (const n in p) if (p[n]) unscale(p[n].translate(0, t.lift || 0, 0), t.un[0], t.un[1], t.un[2]); named(q.back); named(q.head); return q; });
  function marks(plan, T, M, def, back, head, opts) {
    const raw = !!(opts && opts.raw); if (!raw) while (E.cutBody(plan, 1e9));
    const kind = M.orn && def && def.orn ? (def.variant === 'tide' ? 'drops' : def.orn) : null; if (!kind) return;
    const orn = (M.mark = M.orn); M.orn = null; if (!GROW[kind]) return;
    orn.vertexColors = true; if (kind === 'drops') { orn.color.set(0x24506e); orn.emissive.set(0x06121c); orn.emissiveIntensity = 1; orn.roughness = 0.05; orn.metalness = 0.15; }
    if (kind === 'abyss') orn.emissiveIntensity = 1.15; if (kind === 'horns' || kind === 'bones') orn.roughness = 0.85; if (kind === 'spikes') orn.roughness = 0.32;
    orn.needsUpdate = true;
    const Q = raw ? { back: { orn: blank().g, dark: blank().g }, head: {} } : grown(plan, T, kind), dk = Q.back.dark || Q.head.dark ? mkMat(M, { roughness: 0.9 }) : null; if (dk) dk.color.copy(M.dark.color);
    for (const [n, q] of [[back, Q.back], [head, Q.head]]) { if (q.orn) put(n, q.orn, orn); if (q.dark) still(put(n, q.dark, dk)); }
  }

  // ================================================================ ガーゴイル
  // limestone that has stood in the rain for centuries: paler where it is worn, soot in runs down from every ledge, moss where water
  // sits, the broken places raw. (ox, oy, oz: where this part lies in the whole body, so that the pattern runs on over the joints)
  const stone = (ox, oy, oz, o1) => {
    const q = o1 || {};
    return (x, y, z, nx, ny, nz, o) => {
      const X = x + ox, Y = y + oy, Z = z + oz, n = fbm(X * 7, Y * 7, Z * 7), f = vn(X * 30, Y * 30, Z * 30);
      let k = 0.8 + 0.5 * (n - 0.5) + 0.22 * (f - 0.5) + 0.16 * ny;
      // the runs of soot, thickest under the ledges
      const run = c01((vn(X * 17, Y * 1.6, Z * 17) - 0.5) * 3.4) * c01(0.75 - 0.55 * ny), under = c01(-ny * 1.1 - 0.15);
      k *= 1 - 0.48 * run; k *= 1 - 0.42 * under;
      // cracks: a dark line where two slow noises cross
      const cr = c01(1 - abs(vn(X * 4.3 + 9, Y * 4.3, Z * 4.3) - 0.5) / 0.02) * (n > 0.4 ? 1 : 0); k *= 1 - 0.5 * cr;
      let r = k * 1.0, g = k * 0.975, b = k * 0.92;
      const lich = c01((vn(X * 13 + 3, Y * 13, Z * 13) - 0.72) * 9) * c01(ny + 0.7); r = lerp(r, 1.02, lich * 0.6); g = lerp(g, 1.0, lich * 0.6); b = lerp(b, 0.82, lich * 0.6);
      const ms = c01((ny - 0.3) * 2.2 + (fbm(X * 9 + 4, Y * 9, Z * 9) - 0.6) * 6) * (q.moss === undefined ? 1 : q.moss); r = lerp(r, 0.42 + 0.25 * f, ms); g = lerp(g, 0.52 + 0.28 * f, ms); b = lerp(b, 0.26 + 0.12 * f, ms);
      const raw = q.raw ? c01(q.raw(x, y, z)) : 0; if (raw) { const e = 1.12 + 0.2 * (f - 0.5); r = lerp(r, e, raw); g = lerp(g, e * 0.96, raw); b = lerp(b, e * 0.86, raw); }
      const dk = q.dark ? c01(q.dark(x, y, z)) : 0; if (dk) { r *= 1 - 0.82 * dk; g *= 1 - 0.84 * dk; b *= 1 - 0.84 * dk; }
      o[0] = r; o[1] = g; o[2] = b;
    };
  };
  const pits = (x, y, z) => 0.004 * (vn(x * 26, y * 26, z * 26) - 0.5) + 0.007 * (vn(x * 11, y * 11, z * 11) - 0.5);
  const cutp = (S, d, x, y, z, p, n, k) => S.smax(d, (x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2], k || 0.006);
  const inPlane = (x, y, z, p, n) => 1 - abs((x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2]) / 0.012;
  const unit = (a) => { const l = hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
  const gargGeo = slow('gargoyle', function* () {
    const cut = function* (...a) { const g = yield* sculpt(...a); yield; return hewn(g, a[5], 0.78, 0.16, 0.3); }, S = SS(), Gm = {}, smin = S.smin;
    // the trunk (its middle at the joint `body`): a deep ribcage leaning out over the narrow waist, the breast and shoulders of a
    // hound that climbs, the back ridged; a piece gone off the right shoulder
    const C1 = [[-0.25, 0.33, 0.1], unit([-0.8, 0.55, 0.35])], C2 = [[0.1, -0.22, -0.02], unit([0.5, -0.8, 0.45])];
    const spineP = [[0.415, 0.0], [0.33, -0.085], [0.235, -0.135], [0.13, -0.152], [0.025, -0.152], [-0.08, -0.175]];
    yield; Gm.body = yield* cut((x, y, z) => {
      const ax = abs(x);
      let d = S.ell(x, y, z, 0, 0.2, 0.045, 0.182, 0.212, 0.182);
      d = smin(d, S.ell(x, y, z, 0, -0.03, -0.055, 0.108, 0.17, 0.1), 0.07);
      d = smin(d, S.ell(x, y, z, 0, -0.175, -0.07, 0.15, 0.09, 0.12), 0.05);
      d = smin(d, S.ell(ax, y, z, 0.205, 0.285, 0.085, 0.092, 0.1, 0.1), 0.035);
      d = smin(d, S.ell(ax, y, z, 0.085, 0.265, 0.185, 0.098, 0.075, 0.055), 0.022);
      d = smin(d, S.cone(ax, y, z, 0.17, 0.27, -0.09, 0.05, -0.1, -0.13, 0.075, 0.03), 0.04);
      d = smin(d, S.ell(ax, y, z, 0.17, 0.29, -0.15, 0.085, 0.1, 0.085), 0.035);
      d = smin(d, S.cone(x, y, z, 0, 0.3, 0.06, 0, 0.43, 0.19, 0.125, 0.092), 0.05);
      d = smin(d, S.cone(ax, y, z, 0.045, 0.43, 0.1, 0.2, 0.35, 0.0, 0.05, 0.045), 0.035);
      if (d < 0.07) {
        for (let i = 0; i < 3; i++) d = smin(d, S.ell(ax, y, z, 0.04, 0.045 - i * 0.07, 0.068 - i * 0.012 - (i > 1 ? 0.012 : 0), 0.043, 0.034, 0.03), 0.012);
        for (let i = 0; i < 6; i++) { const q = spineP[i]; d = smin(d, S.cone(x, y, z, 0, q[0], q[1], 0, q[0] + 0.035 + 0.01 * i, q[1] - 0.085 + 0.006 * i, 0.034, 0.005), 0.012); }
        // (the ribs showing down its sides)
        const rb = c01((ax - 0.07) * 14) * c01((y - 0.0) * 12) * c01((0.24 - y) * 10); if (rb > 0) d += 0.0085 * rb * sin((y + ax * 0.55 - z * 0.42) * 92);
        d = cutp(S, d, x, y, z, C1[0], C1[1]); d = cutp(S, d, x, y, z, C2[0], C2[1]);
        d += pits(x, y, z);
      }
      return d;
    }, [-0.34, -0.31, -0.32], [0.34, 0.53, 0.32], 0.0272, stone(0, 0.2, 0, { raw: (x, y, z) => max(x < 0 ? inPlane(x, y, z, C1[0], C1[1]) * 3 : 0, y < -0.16 && x > 0 ? inPlane(x, y, z, C2[0], C2[1]) * 3 : 0) }), 1.6, 2500, 0.05);
    // the head: a hound's long jaw and a devil's brow, a snarl cut into the snout; the right horn and half of the left ear gone
    const H1 = [[-0.135, 0.235, -0.085], unit([-0.35, 0.8, -0.5])], H2 = [[0.2, 0.125, -0.06], unit([0.9, 0.3, 0.1])];
    const mouth = (x, y, z) => c01((z - 0.05) * 14) * c01(1.6 - abs(y + 0.052 - (z - 0.1) * 0.08) / 0.014) * c01((0.062 - abs(x)) * 60);
    yield; Gm.head = yield* cut((x, y, z) => {
      const ax = abs(x);
      let d = S.ell(x, y, z, 0, 0.045, -0.035, 0.1, 0.09, 0.115);
      d = smin(d, S.ell(x, y, z, 0, -0.03, -0.09, 0.085, 0.09, 0.08), 0.04);
      d = smin(d, S.cone(x, y, z, 0, 0.0, 0.05, 0, -0.012, 0.215, 0.07, 0.046), 0.03);
      d = smin(d, S.ell(x, y, z, 0, 0.012, 0.24, 0.04, 0.032, 0.036), 0.014);
      d = smin(d, S.cone(ax, y, z, 0.012, 0.075, 0.115, 0.105, 0.108, 0.035, 0.026, 0.024), 0.014);
      d = smin(d, S.ell(ax, y, z, 0.082, -0.012, 0.035, 0.038, 0.045, 0.06), 0.02);
      // (the ears: thin, pricked back)
      { const e = S.cone(ax, y, z * 1.9 + 0.055 + (ax - 0.1) * 0.9, 0.09, 0.045, 0, 0.235, 0.155, 0, 0.044, 0.006); d = smin(d, e * 0.62, 0.012); }
      let h = S.chain(ax, y, z, [[0.06, 0.1, -0.01], [0.1, 0.18, -0.045], [0.145, 0.245, -0.12], [0.15, 0.262, -0.215], [0.13, 0.25, -0.29]], 0.036, 0.008, 0.01);
      if (h < 0.05) { h += 0.0028 * sin(hypot(ax, y - 0.05, z) * 190); if (x < 0) h = cutp(S, h, x, y, z, H1[0], H1[1], 0.004); }
      d = smin(d, h, 0.008);
      if (d < 0.05) {
        d = S.smax(d, -S.ell(ax, y, z, 0.056, 0.05, 0.118, 0.03, 0.022, 0.032), 0.01);
        d = S.smax(d, -S.sph(ax, y, z, 0.02, 0.014, 0.276, 0.011), 0.005);
        if (z > 0.08 && z < 0.24 && y > -0.03) d += 0.0045 * sin(z * 150 + ax * 40) * c01((z - 0.08) * 20) * c01((0.235 - z) * 25);
        d = S.smax(d, -(y + 0.047 - (z - 0.1) * 0.08) * (z > 0.045 ? 1 : 0) - (z > 0.045 ? 0 : 1), 0.008);
        // (its fangs, cut with it)
        for (const [a, b, l, r] of [[0.036, 0.215, 0.06, 0.013], [0.044, 0.16, 0.034, 0.011], [0.05, 0.115, 0.03, 0.012], [0.013, 0.236, 0.026, 0.008]]) d = min(d, S.cone(ax, y, z, a, -0.035, b, a, -0.042 - l, b + 0.006, r, 0.002));
        if (x > 0) d = cutp(S, d, x, y, z, H2[0], H2[1], 0.004);
        d += pits(x, y, z) * 0.55;
      }
      return d;
    }, [-0.26, -0.13, -0.32], [0.26, 0.29, 0.29], 0.0158, stone(0, 0.62, 0.2, { moss: 0.7, raw: (x, y, z) => (x < 0 && y > 0.15 ? inPlane(x, y, z, H1[0], H1[1]) * 3 : x > 0.17 ? inPlane(x, y, z, H2[0], H2[1]) * 3 : 0), dark: (x, y, z) => max(mouth(x, y, z), 1.5 - hypot(abs(x) - 0.056, y - 0.05, z - 0.112) / 0.024) }), 2.0, 2350, 0.05);
    yield; Gm.jaw = yield* cut((x, y, z) => {
      const ax = abs(x);
      let d = S.cone(ax, y, z, 0.056, 0.0, -0.01, 0.022, -0.02, 0.17, 0.032, 0.021);
      d = smin(d, S.cone(x, y, z, 0, -0.022, 0.03, 0, -0.024, 0.17, 0.03, 0.022), 0.02);
      d = smin(d, S.cone(x, y, z, 0, -0.03, 0.165, 0, -0.105, 0.19, 0.02, 0.004), 0.012);
      d = S.smax(d, y - 0.006 - z * 0.03, 0.006);
      if (d < 0.05) { d = S.smax(d, -S.ell(x, y, z, 0, 0.012, 0.085, 0.032, 0.02, 0.085), 0.006); for (const [a, b, l] of [[0.031, 0.18, 0.045], [0.04, 0.13, 0.024], [0.044, 0.09, 0.022]]) d = min(d, S.cone(ax, y, z, a, -0.004, b, a + 0.003, l, b + 0.006, 0.011, 0.002)); d += pits(x, y, z) * 0.5; }
      return d;
    }, [-0.11, -0.13, -0.06], [0.11, 0.06, 0.24], 0.0135, stone(0, 0.57, 0.2, { moss: 0, dark: (x, y, z) => (abs(x) < 0.034 && y > -0.02 && y < 0.02 ? 0.8 : 0) }), 2.0, 480, 0.035);
    // an arm: a climber's, thick at the shoulder, the forearm bound with sinew, a spur at the elbow, four hooked claws
    const armIn = (r) => (x, y, z) => 1 - abs(hypot(x, y, z) - r) / 0.012;
    yield; Gm.upper = yield* cut((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 0, 0.018, -0.2, 0.045, 0.062, 0.046);
      d = smin(d, S.ell(x, y, z, 0.014, -0.02, 0.0, 0.078, 0.092, 0.084), 0.03);
      d = smin(d, S.ell(x, y, z, 0.006, -0.115, 0.058, 0.04, 0.068, 0.034), 0.02);
      d = smin(d, S.ell(x, y, z, 0.018, -0.125, -0.012, 0.042, 0.07, 0.036), 0.02);
      return d < 0.05 ? d + pits(x + 1, y, z) : d;
    }, [-0.09, -0.27, -0.11], [0.12, 0.09, 0.13], 0.0235, stone(0.28, 0.4, 0.15, { dark: (x, y, z) => 0.75 * armIn(0.0)(x - 0.018, y + 0.2, z - 0.045) }), 1.7, 380, 0.035);
    yield; Gm.fore = yield* cut((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 0, 0, -0.165, 0.05, 0.052, 0.033);
      d = smin(d, S.ell(x, y, z, 0.012, -0.06, 0.012, 0.046, 0.07, 0.048), 0.02);
      d = smin(d, S.cone(x, y, z, 0, 0.0, -0.03, 0, 0.055, -0.1, 0.026, 0.004), 0.014);
      d = smin(d, S.ell(x, y, z, 0, -0.195, 0.068, 0.046, 0.036, 0.04), 0.016);
      if (d < 0.09) { for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.03; d = smin(d, S.chain(x, y, z, [[a, -0.205, 0.085], [a * 1.35, -0.235, 0.118], [a * 1.45, -0.275, 0.118], [a * 1.4, -0.315, 0.092]], 0.0165, 0.003, 0.004), 0.006); } d = smin(d, S.chain(x, y, z, [[-0.036, -0.18, 0.06], [-0.062, -0.215, 0.09], [-0.055, -0.262, 0.1]], 0.016, 0.003, 0.004), 0.006); d += pits(x + 2, y, z) * 0.6; }
      return d;
    }, [-0.1, -0.34, -0.13], [0.09, 0.08, 0.16], 0.018, stone(0.3, 0.2, 0.2, { dark: (x, y, z) => max(0.7 * armIn(0.062)(x, y, z), c01((-0.25 - y) * 14) * 0.75) }), 1.8, 480, 0.035);
    // a leg: a lion's, the knee carried forward, the heel high, claws
    yield; Gm.thigh = yield* cut((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0.0, 0, 0.012, -0.115, 0.085, 0.078, 0.047);
      d = smin(d, S.ell(x, y, z, 0.022, -0.035, 0.03, 0.068, 0.1, 0.085), 0.03);
      return d < 0.05 ? d + pits(x + 3, y, z) : d;
    }, [-0.1, -0.2, -0.11], [0.12, 0.09, 0.16], 0.0235, stone(0.14, 0, 0), 1.7, 340, 0.035);
    yield; Gm.shin = yield* cut((x, y, z) => {
      let d = S.cone(x, y, z, 0, 0, 0, 0, -0.1, -0.095, 0.046, 0.028);
      d = smin(d, S.cone(x, y, z, 0, -0.1, -0.095, 0, -0.195, -0.045, 0.029, 0.028), 0.014);
      d = smin(d, S.cone(x, y, z, 0, -0.09, -0.105, 0, -0.06, -0.15, 0.02, 0.003), 0.01);
      d = smin(d, S.ell(x, y, z, 0, -0.205, 0.0, 0.044, 0.026, 0.058), 0.016);
      if (d < 0.09) { for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.034; d = smin(d, S.chain(x, y, z, [[a * 0.8, -0.2, 0.03], [a * 1.3, -0.198, 0.075], [a * 1.4, -0.225, 0.115]], 0.018, 0.003, 0.004), 0.007); } d = S.smax(d, -(y + 0.232), 0.004); d += pits(x + 4, y, z) * 0.6; }
      return d;
    }, [-0.08, -0.245, -0.17], [0.08, 0.07, 0.13], 0.018, stone(0.14, -0.1, 0.08, { dark: (x, y, z) => c01((z - 0.085) * 16) * 0.75 }), 1.8, 430, 0.035);
    // the tail: a rope of stone in two lengths, a barb at its end with a corner off it
    yield; Gm.tail = yield* cut((x, y, z) => { let d = S.chain(x, y, z, [[0, 0.03, 0.05], [0, -0.02, -0.08], [0, -0.085, -0.22], [0, -0.13, -0.38]], 0.066, 0.03, 0.02); for (let i = 0; i < 4; i++) { const u = i / 4, yy = -0.0 - u * 0.105, zz = -0.06 - u * 0.29; d = smin(d, S.cone(x, y, z, 0, yy + 0.04 - u * 0.012, zz, 0, yy + 0.085 - u * 0.02, zz - 0.055, 0.02, 0.003), 0.008); } return d < 0.05 ? d + pits(x, y + 3, z) : d; }, [-0.09, -0.2, -0.45], [0.09, 0.13, 0.12], 0.0225, stone(0, 0.1, -0.25), 1.7, 460, 0.035);
    yield; Gm.tail2 = yield* cut((x, y, z) => {
      let d = S.chain(x, y, z, [[0, 0, 0], [0, -0.035, -0.12], [0, -0.03, -0.26], [0, 0.03, -0.38]], 0.031, 0.015, 0.01);
      { const b = S.cone(abs(x) , y * 1.9 - (z + 0.4) * 0.9 - 0.075, z, 0.0, 0, -0.5, 0.075, 0, -0.385, 0.006, 0.014), c = S.cone(x, y * 1.9 - (z + 0.4) * 0.9 - 0.075, z, 0, 0, -0.52, 0, 0, -0.36, 0.006, 0.034); let e = smin(b, c, 0.03) * 0.6; if (x < 0) e = S.smax(e, -(x + 0.05), 0.004); d = smin(d, e, 0.012); }
      return d < 0.05 ? d + pits(x, y + 4, z) * 0.6 : d;
    }, [-0.1, -0.09, -0.54], [0.1, 0.12, 0.05], 0.018, stone(0, 0, -0.62), 1.8, 380, 0.035);
    // the wings: the arm along the front, the skin between the fingers let into the same slab, sagging a little; its hind edge scalloped,
    // chipped, one end broken off short. inner: from the shoulder to the wrist; outer: the fingers spread from the wrist
    const RA = [0.04, 0.5, 0.98, PI / 2], RL = [0.6, 0.555, 0.5, 0.46];
    const wcol = (ox, seed, edge) => stone(ox, 0.45, -0.15, { moss: 0.55, raw: (x, y, z) => edge(x, z), dark: null });
    const chip = (a, seed) => { const c = vn(a * 9 + seed * 7, seed, 3); return c > 0.6 ? (c - 0.6) * 0.42 : 0; };
    const inner = () => {
      const zb = (u) => -0.41 + 0.085 * sin(PI * min(1, u * 1.1)) - 0.05 * u + chip(u, 1);
      const g = plate(13, 9, (u, v, s) => {
        const w = v ** 1.35, x = u * 0.645 - 0.01, z = lerp(0.036, zb(u), w), bow = 0.03 * sin(PI * u) - 0.035 * sin(PI * min(1, v * 1.05)) * (0.4 + 0.6 * sin(PI * u));
        const arm = max(0, 1 - ((z + 0.006) / 0.045) ** 2) ** 0.5 * lerp(0.052, 0.036, u), brace = exp(-(((x - 0.05 - 0.62 * v * 0.55) / 0.024) ** 2)) * 0.02 * (1 - 0.6 * v) + exp(-(((x - 0.33 - 0.36 * v) / 0.02) ** 2)) * 0.016 * (1 - 0.7 * v), root = exp(-((u / 0.12) ** 2)) * 0.035 * (1 - v);
        const t = max(arm, 0.0105 + brace * (s > 0 ? 1 : 0.55) + root) + 0.004 * (vn(x * 22, z * 22, s * 3) - 0.5);
        return [x, bow + s * t, z];
      });
      return g;
    };
    const outer = (broken) => {
      const R = (th) => { let i = 0; while (i < 2 && th > RA[i + 1]) i++; const k = c01((th - RA[i]) / (RA[i + 1] - RA[i])), r = lerp(RL[i], RL[i + 1], k) - 0.115 * sin(PI * k) ** 0.8 + 0 * i; let q = r - chip(th, broken ? 5 : 3) * 0.8; if (broken) q = min(q, 0.3 + th * 0.16 + 0.05 * (vn(th * 14, 1, 2) - 0.5) + 0.05 * abs(sin(th * 9))); return q; };
      return plate(8, 19, (u, v, s) => {
        const th = lerp(-0.02, PI / 2, v), r = u * R(max(th, RA[0])), x = r * cos(th), z = -r * sin(th) + (v < 0.03 ? 0.03 * (1 - u * 0.6) : 0); let rib = 0;
        for (let i = 0; i < 3; i++) rib = max(rib, exp(-(((th - RA[i]) * r / (0.021 - 0.006 * u)) ** 2)) * (i ? 0.022 : 0.03) * (1 - 0.6 * u));
        const hub = exp(-((r / 0.05) ** 2)) * 0.034, t = 0.0105 + rib * (s > 0 ? 1 : 0.6) + hub - 0.003 * u + 0.0035 * (vn(x * 24, z * 24, s * 3 + 9) - 0.5);
        const sag = -0.05 * u * u * 0.6 - 0.02 * sin(PI * u) * (0.5 - 0.5 * cos((th - RA[0]) * 13));
        return [x, sag + s * t, z];
      });
    };
    const claw = (x, y, z, r, b) => xf(rod([[0, 0, 0], [0, 0.02, 0.05], [0, -0.01, 0.1], [0, -0.05, 0.12]], (u) => 0.02 * (1 - u) + 0.002, 6, 6), [x, y, z], [r, b || 0, 0]);
    const ew = (x, z) => 0, wi = thinned(inner(), 340);
    yield; Gm.wingR = cmerge([paint(wi, wcol(0.25, 1, (x, z) => 0)), paint(rod([[-0.01, 0, 0.0], [0.03, 0.01, 0.0]], () => 0.066, 3, 8), stone(0.25, 0.45, -0.15), 3.4)]); Gm.wingL = flipX(Gm.wingR);
    yield; Gm.tipR = cmerge([paint(thinned(outer(false), 340), wcol(0.9, 3, (x, z) => 0)), paint(claw(0.0, 0.03, 0.02, -0.4), stone(0.9, 0.4, 0, { moss: 0, dark: (x, y, z) => c01((z - 0.07) * 14) * 0.7 }), 4)]);
    const bk = 0.3; Gm.tipL = flipX(cmerge([paint(thinned(outer(true), 320), wcol(0.9, 5, (x, z) => { const r = hypot(x, z), th = Math.atan2(-z, x); return th < 1.1 && r > bk + th * 0.16 - 0.035 ? 1 : 0; })), paint(claw(0.0, 0.03, 0.02, -0.4), stone(0.9, 0.4, 0, { moss: 0 }), 4)]));
    Gm.upperL = flipX(Gm.upper); Gm.foreL = flipX(Gm.fore); Gm.thighL = flipX(Gm.thigh);
    // the points of light far back in the sockets
    Gm.eyes = cmerge([-1, 1].map((s) => { const g = new THREE.SphereGeometry(0.0095, 8, 6); g.scale(1.25, 0.8, 0.7); g.translate(s * 0.056, 0.047, 0.104); return paint(g, flat(1, 1, 1)); }));
    return named(Gm);
  });
  const gargMarks = () => gk('gargoyle|T', () => { const Gm = gargGeo(); return {
    back: Gm.body, head: Gm.head, s: 1, spine: [[0, 0.36, -0.07], [0, 0.26, -0.13], [0, 0.14, -0.15], [0, 0.02, -0.155], [0, -0.1, -0.18]], side: [[-0.23, 0.36, 0.03], [0.23, 0.36, 0.03]],
    horns: [-1, 1].map((s) => ({ p: [[s * 0.05, 0.1, 0.03], [s * 0.13, 0.22, 0.03], [s * 0.25, 0.28, -0.05], [s * 0.31, 0.2, -0.17], [s * 0.27, 0.09, -0.2]], r: 0.042 })),
    seams: [[[0.02, 0.38, -0.05], [-0.03, 0.27, -0.13], [0.035, 0.15, -0.15], [-0.02, 0.02, -0.155], [0.02, -0.13, -0.18]], [[0.05, 0.3, -0.12], [0.12, 0.22, -0.14], [0.15, 0.1, -0.08]], [[-0.05, 0.2, -0.14], [-0.12, 0.12, -0.12], [-0.14, 0.02, -0.06]], [[0.02, 0.3, 0.23], [-0.02, 0.2, 0.24], [0.03, 0.08, 0.16]]],
    mask: (x, y, z, nx, ny) => (z > -0.02 && z < 0.27 && y > 0.0 ? 1.1 - abs(x) * 7 + (ny - 0.3) : -1),
  }; });
  B.gargoyle = function (root, M, opts, def) {
    const Gm = shapes(opts, gargGeo), st = nap(coat(M.skin, 'rock-', { roughness: 0.96 }), 0.07);
    gaze(M.eye, 1.2, 2.8, 0.015);
    const body = joint(root, 0, 0.2, 0); put(body, Gm.body, st);
    const head = joint(body, 0, 0.42, 0.2); put(head, Gm.head, st); put(head, Gm.eyes, M.eye);
    const jaw = joint(head, 0, -0.058, 0.02); put(jaw, Gm.jaw, st);
    const wings = [];
    for (const s of [-1, 1]) { const sh = joint(body, s * 0.22, 0.25, -0.15); put(sh, s > 0 ? Gm.wingR : Gm.wingL, st); const tip = joint(sh, s * 0.64, 0, 0); put(tip, s > 0 ? Gm.tipR : Gm.tipL, st); wings.push({ sh, tip, s }); }
    const arms = [];
    for (const s of [-1, 1]) { const a = joint(body, s * 0.27, 0.22, 0.13); put(a, s > 0 ? Gm.upper : Gm.upperL, st); const el = joint(a, s * 0.018, -0.2, 0.045); put(el, s > 0 ? Gm.fore : Gm.foreL, st); arms.push({ sh: a, el, s }); }
    // the stone in its right hand: the very model the thrown one uses (same scale, so what you see is what hits)
    const rock = X.mesh(arms[1].el, G.Props.PG.dode, G.world.mats.rock, 0.26, 0.26, 0.26, 0, -0.25, 0.14); rock.visible = false;
    let relT = null; // when the throw was released (the arm swings through from there)
    const L = [-1, 1].map((s) => { const hip = joint(body, s * 0.115, -0.185, -0.045); put(hip, s > 0 ? Gm.thigh : Gm.thighL, st); const kn = joint(hip, s * 0.012, -0.115, 0.085); put(kn, Gm.shin, st); return { hip, kn }; });
    const tail = joint(body, 0, -0.14, -0.15), tail2 = joint(tail, 0, -0.13, -0.38); put(tail, Gm.tail, st); put(tail2, Gm.tail2, st);
    marks('gargoyle', gargMarks, M, def, body, head, opts);
    return {
      J: { body, head, wings, rock, jaw, L, tail }, h: 1.4, r: 0.6, fly: true,
      hits: balls([[head, 0, -0.06, 0.02, 0.23, 1], [body, 0, 0.22, 0.016, 0.27], [tail, 0, -0.014, 0.075, 0.19], [tail, 0, -0.09, -0.23, 0.11]].concat([0, 1].flatMap((i) => { const s = i ? 1 : -1, w = wings[i]; return [[body, s * 0.283, 0.171, 0.155, 0.138], [w.sh, s * 0.33, 0.017, -0.155, 0.105], [w.tip, s * 0.02, 0.002, -0.023, 0.118], [w.tip, s * 0.217, -0.026, -0.193, 0.095]]; }))),
      orn: { head, back: body, backZ: [-0.2, 0.1], backY: 0.35 },
      animate(a) {
        const t = a.t, w = a.wind, f = sin(t * (w > 0 ? 4 : 7));
        for (const wg of wings) { wg.sh.rotation.z = wg.s * (f * 0.7 + 0.15); wg.tip.rotation.z = wg.s * sin(t * (w > 0 ? 4 : 7) - 0.55) * 0.45; }
        head.rotation.x = -w * 0.4 + a.flinch * 0.5; jaw.rotation.x = 0.1 + 0.05 * sin(t * 1.9) + 0.42 * w + 0.3 * a.atk + 0.3 * a.flinch;
        arms.forEach((A, i) => { A.sh.rotation.x = -0.3 - a.atk * 0.8 + sin(t * 3 + i) * 0.1; A.sh.rotation.z = A.s * 0.16; A.el.rotation.x = -0.75 + 0.12 * sin(t * 3 + i + 0.7); });
        // the right arm cocks the stone back over its shoulder while it winds up, then whips it forward at the release
        const R = arms[1];
        if (w > 0.02) { rock.visible = true; rock.scale.setScalar(0.26 * min(1, w * 3)); R.sh.rotation.x = -0.3 - min(1, w * 1.15) * 3.0; R.el.rotation.x = -0.75 - 0.5 * min(1, w * 1.15); relT = null; }
        else { rock.visible = false; if (a.atk >= 1 && relT === null) relT = t; if (a.atk <= 0) relT = null; if (relT !== null) { const k = min(1, (t - relT) / 0.12); R.sh.rotation.x = -3.3 + k * 2.9; R.el.rotation.x = -1.25 + k * 1.05; } }
        body.position.y = 0.2 + sin(t * 3.5) * 0.08;
        for (const l of L) { l.hip.rotation.x = 0; l.kn.rotation.x = 0; }
        tail.rotation.x = 0.12 * sin(t * 3.5 - 0.8) + 0.35 * w; tail.rotation.y = 0.16 * sin(t * 1.3); tail2.rotation.x = 0.2 * sin(t * 3.5 - 1.6) - 0.3 * w; tail2.rotation.y = 0.22 * sin(t * 1.3 - 0.9);
      },
    };
  };

  // ================================================================ 岩石ゴーレム
  // a rock as it splits: the space within a dozen flat faces round an ellipsoid (a, b, c) at c, no two alike, its edges a little worn
  const stoneOf = (seed, cx, cy, cz, a, b, c, o) => {
    const n = (o && o.n) || 13, F = [], tl = (o && o.tilt) || 0;
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * i + 1) / n + 0.3 * (hsh(seed, i, 1) - 0.5), r = sqrt(max(0, 1 - y * y)), t = i * 2.39996 + seed * 1.7 + 0.9 * (hsh(seed, i, 2) - 0.5); let N = [cos(t) * r, y, sin(t) * r];
      if (tl) N = [N[0] * cos(tl) - N[1] * sin(tl), N[0] * sin(tl) + N[1] * cos(tl), N[2]]; const l = hypot(N[0], N[1], N[2]); N = [N[0] / l, N[1] / l, N[2] / l];
      F.push(N[0], N[1], N[2], hypot(N[0] * a, N[1] * b, N[2] * c) * (0.8 + 0.17 * hsh(seed, i, 3)));
    }
    return { F, x: cx, y: cy, z: cz, R: max(a, b, c) * 1.12, id: seed, soil: false, k: min(a, b, c) * 0.035 };
  };
  const rockD = (q, x, y, z) => {
    x -= q.x; y -= q.y; z -= q.z; const l = sqrt(x * x + y * y + z * z) - q.R; if (l > 0.14) return l;
    const F = q.F, k = q.k; let m = -9, m2 = -9; for (let i = 0; i < F.length; i += 4) { const d = F[i] * x + F[i + 1] * y + F[i + 2] * z - F[i + 3]; if (d > m) { m2 = m; m = d; } else if (d > m2) m2 = d; }
    const h = k - (m - m2); return h > 0 ? m + h * h / (4 * k) : m;
  };
  // a heap of them with earth packed between: which one a point belongs to is left in HIT
  let HIT = null; const EARTH = { id: 0, soil: true };
  const heap = (R, soil) => (x, y, z) => {
    let d = 9; HIT = EARTH; for (let i = 0; i < R.length; i++) { const v = rockD(R[i], x, y, z); if (v < d) { d = v; HIT = R[i]; } }
    if (soil) { const v = soil(x, y, z); if (v < 0.12) { const w = v + 0.05 * (vn(x * 9, y * 9, z * 9) - 0.5) + 0.022 * (vn(x * 24, y * 24, z * 24) - 0.5); if (w < d) { d = w; HIT = EARTH; } } else if (v < d) { d = v; HIT = EARTH; } }
    return d < 0.1 && !HIT.soil ? d + 0.013 * (vn(x * 8 + HIT.id, y * 8, z * 8) - 0.5) + 0.008 * (vn(x * 21, y * 21, z * 21) - 0.5) : d;
  };
  // each stone its own: its grey, the beds it was laid down in, faces split fresh and faces that have been out in the weather
  const crag = (fn, oy, moss) => (x, y, z, nx, ny, nz, o) => {
    fn(x - nx * 0.012, y - ny * 0.012, z - nz * 0.012); const q = HIT, f = vn(x * 26, y * 26 + oy, z * 26), n = fbm(x * 4, y * 4 + oy, z * 4);
    if (q.soil) { const k = 0.34 + 0.22 * f + 0.1 * n; o[0] = k * 1.06; o[1] = k * 0.87; o[2] = k * 0.68; return; }
    const h1 = hsh(q.id, 1, 9), h2 = hsh(q.id, 2, 9), h3 = hsh(q.id, 3, 9), sx = (h1 - 0.5) * 1.4, sz = (h2 - 0.5) * 1.4, bed = (x - q.x) * sx + (y - q.y) + (z - q.z) * sz;
    let k = 0.74 + 0.34 * h3 + 0.18 * (n - 0.5) + 0.26 * (f - 0.5) + 0.12 * ny;
    k *= 1 - 0.26 * c01((vn(bed * 21 + q.id * 3, x * 1.5, z * 1.5) - 0.52) * 5) * (h2 > 0.3 ? 1 : 0.3);
    const cr = c01(1 - abs(vn(x * 3.1 + q.id, y * 3.1, z * 3.1) - 0.5) / 0.02); k *= 1 - 0.55 * cr;
    const wet = c01((vn(x * 7, y * 1.1 + oy, z * 7) - 0.56) * 4) * c01(0.7 - ny); k *= 1 - 0.3 * wet;
    let r = k * (0.98 + 0.07 * (h1 - 0.5)), g = k * 0.98, b = k * (0.93 + 0.08 * (h2 - 0.5));
    const li = c01((vn(x * 9 + 5, y * 9 + oy, z * 9) - 0.7) * 9) * c01(ny + 0.8); r = lerp(r, 0.98, li * 0.55); g = lerp(g, 1.0, li * 0.55); b = lerp(b, 0.78, li * 0.55);
    const ms = c01((ny - 0.42) * 2.4 + (fbm(x * 5 + 4, y * 5 + oy, z * 5) - 0.55) * 5) * moss; r = lerp(r, 0.34 + 0.24 * f, ms); g = lerp(g, 0.42 + 0.27 * f, ms); b = lerp(b, 0.18 + 0.12 * f, ms);
    o[0] = r; o[1] = g; o[2] = b;
  };
  const BARK = (x, y, z, nx, ny, nz, o) => { const k = 0.42 + 0.3 * vn(x * 30, y * 9, z * 30); o[0] = k * 0.92; o[1] = k * 0.8; o[2] = k * 0.66; };
  // a root: hang: free in the air; else it creeps over the shape g between these points, in and out of the gaps, thin at both ends
  const root = (P, r, n) => paint(rod(P, (u) => r * min(1, 0.35 + 4 * u) * (1 - 0.86 * u) * (1 + 0.3 * sin(u * 17 + r * 900)), n || 8, 5), BARK, 5);
  const creep = (g, P, r, n, seed) => {
    const cv = new THREE.CatmullRomCurve3(P.map((p) => V(p[0], p[1], p[2]))), Q = [], m = n * 2;
    for (let i = 0; i <= m; i++) { const q = cv.getPoint(i / m), a = near(g, q.x + (hsh(i, seed, 1) - 0.5) * r * 3, q.y, q.z + (hsh(i, seed, 2) - 0.5) * r * 3), k = i === 0 ? -1.6 : (hsh(i, seed, 3) < 0.16 ? -0.7 : 0.35); Q.push([a.p.x + a.n.x * r * k, a.p.y + a.n.y * r * k, a.p.z + a.n.z * r * k]); }
    for (let i = 1; i < m; i++) for (let j = 0; j < 3; j++) Q[i][j] = (Q[i - 1][j] + Q[i][j] * 2 + Q[i + 1][j]) / 4; return root(Q, r, m);
  };
  // blades of dead grass out of the moss at a point of a shape
  const grass = (g, x, y, z, n, h, seed) => {
    const P = [], N = [], C = []; for (let i = 0; i < n; i++) { const a = near(g, x + (hsh(i, seed, 1) - 0.5) * 0.26, y, z + (hsh(i, seed, 2) - 0.5) * 0.22), e = hsh(i, seed, 3) * 6.28, l = h * (0.5 + 0.7 * hsh(i, seed, 4)), dx = cos(e), dz = sin(e), w = 0.011, q = a.p; const A = [q.x - dz * w, q.y - 0.02, q.z + dx * w], B1 = [q.x + dz * w, q.y - 0.02, q.z - dx * w], T1 = [q.x + dx * l * 0.55, q.y + l, q.z + dz * l * 0.55]; P.push(...A, ...B1, ...T1, ...B1, ...A, ...T1); for (let j = 0; j < 6; j++) N.push(0, 1, 0); const k = 0.4 + 0.35 * hsh(i, seed, 5); for (let j = 0; j < 6; j++) { const t = j === 2 || j === 5 ? 1.5 : 0.7; C.push(k * t * 1.05, k * t, k * t * 0.55); } }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return o;
  };
  // (one born of an element glows where its stones are darkest, enemies.js elLook: here that is the earth between them and the cracks in them,
  // and next to nothing along its flat faces)
  if (E.elK && E.elK.golem) E.elK.golem.set(0.05, 0.1, 0.85, 0.17);
  const golemGeo = slow('golem', function* () {
    const S = SS(), Gm = {};
    const mk = function* (R, soil, b0, b1, cell, want, oy, moss) { const f = heap(R, soil), g = yield* sculpt(f, b0, b1, cell, crag(f, oy, moss), 1.2, want, 0.11); yield; return hewn(g, 0.8, 0.87, 0.42, 0.5); };
    // the trunk: two great blocks leaning together over a cleft, a slab for a back, one shoulder heaped higher than the other
    const T = [stoneOf(3, -0.31, 0.6, 0.08, 0.5, 0.52, 0.45, { n: 14, tilt: 0.22 }), stoneOf(8, 0.45, 0.52, 0.09, 0.4, 0.47, 0.42, { n: 13, tilt: -0.3 }), stoneOf(12, 0.03, 0.06, 0.04, 0.43, 0.27, 0.38, { tilt: 0.1 }), stoneOf(21, 0.02, 0.6, -0.33, 0.68, 0.58, 0.3, { n: 15, tilt: -0.12 }),
      stoneOf(33, 0.52, 1.0, -0.1, 0.47, 0.35, 0.45, { n: 14, tilt: 0.3 }), stoneOf(41, -0.54, 0.95, -0.08, 0.4, 0.26, 0.4, { tilt: -0.24 }), stoneOf(52, -0.02, 0.95, -0.26, 0.28, 0.22, 0.24),
      stoneOf(61, 0.1, 0.2, 0.36, 0.14, 0.12, 0.12, { n: 9 }), stoneOf(62, 0.1, 0.86, 0.3, 0.13, 0.1, 0.13, { n: 9 }), stoneOf(63, -0.36, 0.14, 0.27, 0.15, 0.12, 0.13, { n: 9 }), stoneOf(64, 0.44, 0.1, 0.18, 0.16, 0.13, 0.15, { n: 9 }), stoneOf(65, 0.3, 0.98, 0.26, 0.11, 0.1, 0.1, { n: 8 }), stoneOf(66, -0.52, 0.2, -0.1, 0.17, 0.15, 0.18, { n: 9 }), stoneOf(67, 0.82, 0.78, -0.22, 0.13, 0.12, 0.13, { n: 8 }), stoneOf(68, -0.1, 0.12, -0.34, 0.2, 0.14, 0.14, { n: 9 })];
    yield; const to = yield* mk(T, (x, y, z) => S.ell(x, y, z, 0.02, 0.52, -0.03, 0.62, 0.56, 0.31), [-1.08, -0.3, -0.72], [1.1, 1.42, 0.62], 0.0545, 3000, 0, 1);
    Gm.torso = cmerge([to,
      creep(to, [[0.42, 1.3, 0.1], [0.5, 1.05, 0.4], [0.36, 0.8, 0.5], [0.44, 0.56, 0.5], [0.34, 0.3, 0.45], [0.4, 0.12, 0.35]], 0.032, 9, 1), creep(to, [[0.5, 1.0, 0.42], [0.62, 0.8, 0.45], [0.72, 0.6, 0.35], [0.7, 0.4, 0.3]], 0.02, 6, 2), creep(to, [[0.4, 0.75, 0.5], [0.24, 0.6, 0.45], [0.16, 0.4, 0.4]], 0.016, 5, 3),
      creep(to, [[-0.4, 1.2, -0.2], [-0.4, 0.98, -0.55], [-0.16, 0.72, -0.65], [-0.22, 0.44, -0.62], [-0.05, 0.15, -0.5]], 0.036, 9, 4), creep(to, [[-0.2, 0.78, -0.65], [0.06, 0.62, -0.65], [0.24, 0.36, -0.6]], 0.022, 6, 5), creep(to, [[-0.5, 1.2, 0.12], [-0.6, 0.95, 0.4], [-0.45, 0.7, 0.55]], 0.02, 6, 6),
      root([[-0.3, 0.02, 0.28], [-0.35, -0.12, 0.33], [-0.31, -0.24, 0.31], [-0.35, -0.36, 0.33]], 0.015, 6), root([[0.24, 0.0, 0.28], [0.3, -0.13, 0.32], [0.26, -0.24, 0.33], [0.29, -0.4, 0.31]], 0.012, 6),
      grass(to, 0.52, 1.5, -0.1, 26, 0.2, 1), grass(to, -0.52, 1.4, -0.08, 16, 0.15, 2), grass(to, 0, 1.4, -0.36, 14, 0.15, 3)]);
    yield; const hp = yield* mk([stoneOf(71, 0.0, 0.02, -0.02, 0.5, 0.3, 0.38, { n: 14 }), stoneOf(72, 0.25, -0.12, 0.1, 0.25, 0.22, 0.27), stoneOf(73, -0.24, -0.1, 0.08, 0.27, 0.2, 0.28), stoneOf(74, 0.02, -0.16, 0.18, 0.13, 0.13, 0.13, { n: 9 }), stoneOf(75, 0, 0.0, -0.33, 0.2, 0.17, 0.13, { n: 9 })], (x, y, z) => S.ell(x, y, z, 0, -0.02, 0, 0.44, 0.27, 0.32), [-0.62, -0.42, -0.54], [0.62, 0.4, 0.48], 0.052, 950, 3, 0.4);
    Gm.hips = cmerge([hp, root([[0.05, 0.02, 0.36], [0.0, -0.14, 0.36], [0.06, -0.32, 0.31], [0.02, -0.46, 0.33]], 0.018, 7), root([[-0.16, -0.05, 0.34], [-0.2, -0.2, 0.36], [-0.14, -0.36, 0.33]], 0.012, 5)]);
    // the head: a lump of the same cliff sunk between the shoulders, a ledge for a brow, and under it a black gap
    const he = [stoneOf(81, 0.01, 0.03, -0.05, 0.25, 0.21, 0.21, { n: 13, tilt: 0.14 }), stoneOf(82, 0.0, 0.115, 0.11, 0.25, 0.085, 0.16, { n: 12, tilt: -0.1 }), stoneOf(83, 0.015, -0.13, 0.09, 0.175, 0.09, 0.155, { n: 11, tilt: 0.12 }), stoneOf(84, -0.2, -0.03, 0.04, 0.09, 0.12, 0.13, { n: 9 }), stoneOf(85, 0.21, -0.05, 0.03, 0.08, 0.1, 0.12, { n: 9 }), stoneOf(86, 0.03, -0.012, 0.185, 0.034, 0.07, 0.05, { n: 8 }), stoneOf(87, 0.12, 0.2, -0.08, 0.13, 0.09, 0.13, { n: 9 })];
    yield; const hd = yield* mk(he, (x, y, z) => S.ell(x, y, z, 0, -0.12, -0.06, 0.18, 0.16, 0.16), [-0.34, -0.32, -0.34], [0.34, 0.34, 0.34], 0.0265, 1350, 5, 1);
    Gm.head = cmerge([hd, grass(hd, 0.03, 0.4, -0.06, 12, 0.11, 5), creep(hd, [[-0.14, 0.24, 0.1], [-0.2, 0.08, 0.2], [-0.2, -0.08, 0.2], [-0.16, -0.24, 0.16]], 0.011, 5, 10)]);
    Gm.eyes = cmerge([[-0.1, 0.018, 0.128, 0.03, 0.0125, 0.12], [0.105, 0.012, 0.124, 0.024, 0.01, -0.16]].map(([x, y, z, a, b, r]) => { const g = new THREE.SphereGeometry(1, 8, 6); g.scale(a, b, 0.015); return paint(xf(g, [x, y, z], [0, 0, r]), flat(1, 1, 1)); }));
    // an arm: the shoulder a boulder, the forearm widening into a fist of four stones; earth and roots hold it at the elbow
    yield; const up = yield* mk([stoneOf(91, 0.02, 0.0, 0, 0.36, 0.33, 0.36, { n: 14, tilt: 0.2 }), stoneOf(92, 0.0, -0.45, 0, 0.235, 0.34, 0.25, { tilt: -0.12 }), stoneOf(93, 0.2, -0.25, 0.12, 0.12, 0.12, 0.12, { n: 9 }), stoneOf(94, -0.13, -0.24, 0.16, 0.12, 0.11, 0.1, { n: 9 }), stoneOf(95, 0.05, -0.27, -0.21, 0.13, 0.13, 0.11, { n: 9 })], (x, y, z) => S.cone(x, y, z, 0, 0, 0, 0, -0.82, 0, 0.23, 0.14), [-0.42, -0.96, -0.42], [0.46, 0.4, 0.44], 0.05, 780, 7, 0.9);
    Gm.upper = cmerge([up, creep(up, [[0.2, 0.12, 0.3], [0.26, -0.2, 0.3], [0.1, -0.45, 0.3], [0.17, -0.7, 0.22]], 0.026, 6, 7), creep(up, [[-0.1, 0.0, -0.36], [-0.16, -0.35, -0.3], [-0.04, -0.7, -0.25]], 0.022, 6, 8)]);
    yield; const fo = yield* mk([stoneOf(101, 0.0, -0.33, 0.0, 0.26, 0.33, 0.27, { n: 13, tilt: 0.1 }), stoneOf(102, 0.02, -0.72, 0.03, 0.34, 0.27, 0.34, { n: 14, tilt: -0.1 }), stoneOf(103, -0.21, -0.9, 0.2, 0.125, 0.14, 0.15, { n: 10 }), stoneOf(104, 0.015, -0.94, 0.23, 0.125, 0.13, 0.15, { n: 10 }), stoneOf(105, 0.23, -0.89, 0.19, 0.125, 0.14, 0.15, { n: 10 }), stoneOf(106, -0.32, -0.7, 0.2, 0.11, 0.17, 0.13, { n: 10, tilt: 0.4 }), stoneOf(107, 0.13, -0.02, 0.13, 0.13, 0.12, 0.12, { n: 9 }), stoneOf(108, -0.13, 0.03, 0.09, 0.13, 0.12, 0.13, { n: 9 }), stoneOf(109, 0.02, 0.0, -0.17, 0.15, 0.14, 0.12, { n: 9 })], (x, y, z) => min(S.ell(x, y, z, 0, -0.02, 0, 0.17, 0.17, 0.17), S.cone(x, y, z, 0, 0, 0, 0, -0.75, 0.03, 0.16, 0.25)), [-0.5, -1.1, -0.42], [0.46, 0.22, 0.46], 0.0465, 1480, 9, 0.6);
    Gm.fore = cmerge([fo, creep(fo, [[0.1, 0.1, 0.2], [0.2, -0.2, 0.3], [0.08, -0.42, 0.32], [0.2, -0.62, 0.36]], 0.02, 6, 9)]);
    yield; Gm.thigh = yield* mk([stoneOf(111, 0.0, -0.24, 0, 0.28, 0.35, 0.29, { n: 13, tilt: 0.12 }), stoneOf(112, 0.16, -0.05, 0.15, 0.13, 0.13, 0.12, { n: 9 })], (x, y, z) => S.cone(x, y, z, 0, 0, 0, 0, -0.58, 0.02, 0.19, 0.15), [-0.36, -0.78, -0.38], [0.36, 0.24, 0.38], 0.052, 480, 11, 0.3);
    yield; Gm.shin = yield* mk([stoneOf(121, 0.0, -0.27, -0.01, 0.255, 0.28, 0.26, { n: 13, tilt: -0.14 }), stoneOf(122, 0.0, -0.545, 0.05, 0.32, 0.13, 0.36, { n: 14 }), stoneOf(123, -0.16, -0.56, 0.33, 0.13, 0.1, 0.13, { n: 9 }), stoneOf(124, 0.13, -0.555, 0.35, 0.14, 0.11, 0.13, { n: 9 }), stoneOf(125, 0.03, 0.0, 0.17, 0.17, 0.15, 0.11, { n: 10 }), stoneOf(126, -0.05, -0.02, -0.16, 0.14, 0.12, 0.1, { n: 9 })], (x, y, z) => S.cone(x, y, z, 0, 0, 0, 0, -0.5, 0.02, 0.165, 0.24), [-0.45, -0.79, -0.44], [0.45, 0.22, 0.56], 0.05, 1000, 13, 0.5);
    Gm.upperL = flipX(Gm.upper); Gm.foreL = flipX(Gm.fore); Gm.thighL = flipX(Gm.thigh); Gm.shinL = flipX(Gm.shin);
    // what glows far down in the cleft: a lump of ore, round 1 (the joint pulses it at 0.085)
    // what burns in it: a vein of ore along the bottom of the cleft (at each height, where a straight look into the stone goes deepest)
    const cleft = heap(T, null), vein = []; for (let i = 0; i <= 9; i++) {
      const y = 0.32 + 0.06 * i; let bx = 0.1, bz = 9; for (let x = 0.0; x < 0.24; x += 0.02) { let z = 0.62; for (let q = 0; q < 14; q++) { const d = cleft(x, y, z); if (d < 0.004) break; z -= d * 0.9; } if (z < bz && z > -0.1) { bz = z; bx = x; } }
      vein.push([(bx + 0.012 * (hsh(i, 1, 411) - 0.5) - 0.09) / 0.085, (y - 0.58) / 0.085, (bz + 0.004 - 0.2) / 0.085]);
    }
    Gm.ore = paint(rod(vein, (u) => (hsh(floor(u * 12), 2, 411) < 0.3 ? 0.005 : 0.013 + 0.014 * hsh(floor(u * 12), 3, 411)) * (0.25 + 0.75 * min(1, 5 * u, 5 * (1 - u))) / 0.085, 12, 6), (x, y, z, nx, ny, nz, o) => { const k = 0.7 + 0.75 * vn(x * 3, y * 2.4, 3); o[0] = k; o[1] = k * (0.66 + 0.33 * k); o[2] = k * k * 0.8; });
    alsoSoft(Gm.torso, to); alsoSoft(Gm.head, hd); return named(Gm);
  });
  const golemMarks = () => gk('golem|T', () => { const Gm = golemGeo(); return {
    back: Gm.torso, head: Gm.head, s: 2.1, spine: [[0.02, 1.15, -0.4], [0.05, 0.95, -0.55], [0.0, 0.7, -0.62], [0.02, 0.42, -0.6]], side: [[-0.6, 1.2, -0.08], [0.6, 1.35, -0.1]],
    horns: [-1, 1].map((s) => ({ p: [[s * 0.15, 0.1, 0.0], [s * 0.33, 0.2, 0.03], [s * 0.48, 0.36, 0.08], [s * 0.5, 0.55, 0.16], [s * 0.43, 0.68, 0.22]], r: 0.075 })),
    seams: [[[0.0, 1.2, -0.42], [-0.08, 0.95, -0.55], [0.1, 0.7, -0.62], [-0.03, 0.4, -0.6]], [[0.12, 0.72, -0.62], [0.36, 0.62, -0.58], [0.6, 0.8, -0.4], [0.75, 1.05, -0.2]], [[0.1, 1.0, 0.4], [0.05, 0.75, 0.45], [0.12, 0.5, 0.45], [0.02, 0.2, 0.42]], [[-0.05, 0.62, 0.5], [-0.35, 0.75, 0.5], [-0.62, 0.68, 0.35]]],
    mask: (x, y, z, nx, ny) => (z > 0.0 && y > 0.02 ? 1.0 - abs(x) * 3 + (ny - 0.3) : -1),
  }; });
  B.golem = function (root, M, opts, def) {
    const Gm = shapes(opts, golemGeo), st = coat(M.skin, 'rock-', { roughness: 1.0 }); if (def.auFix) st.color.multiplyScalar(def.auFix === 'fire' ? 0.42 : 0.75); st.normalScale.set(1.1, 1.1);
    const hips = joint(root, 0, 1.3, 0); put(hips, Gm.hips, st);
    const torso = joint(hips, 0, 0.3, 0); put(torso, Gm.torso, st);
    gaze(M.eye, 0.8, 5, 0.018); const glow = put(torso, Gm.ore, M.eye, 0.09, 0.58, 0.2); glow.scale.setScalar(0.085); still(glow);
    const head = joint(torso, 0, 1.05, 0.12); put(head, Gm.head, st, 0, 0.02, 0.1); still(put(head, Gm.eyes, M.eye, 0, 0.02, 0.1));
    const arms = [];
    for (const s of [-1, 1]) { const sh = joint(torso, s * 0.75, 0.75, 0); put(sh, s > 0 ? Gm.upper : Gm.upperL, st); const el = joint(sh, 0, -0.8, 0); put(el, s > 0 ? Gm.fore : Gm.foreL, st); arms.push({ sh, el }); }
    const L = [-1, 1].map((s) => { const hip = joint(hips, s * 0.32, -0.15, 0); put(hip, s > 0 ? Gm.thigh : Gm.thighL, st); const kn = joint(hip, 0, -0.575, 0); put(kn, s > 0 ? Gm.shin : Gm.shinL, st); return { hip, kn }; });
    marks('golem', golemMarks, M, def, torso, head, opts);
    return {
      J: { torso, head, arms, L, glow }, h: 3.2, r: 1.0,
      noCore: true, hits: balls([[head, 0, -0.08, -0.02, 0.322, 1], [torso, 0, 0.56, -0.035, 0.63], [torso, 0, 1, -0.21, 0.335], [hips, 0, -0.08, 0.02, 0.42]].concat([0, 1].flatMap((i) => { const s = i ? 1 : -1; return [[arms[i].sh, s * -0.07, -0.01, -0.02, 0.46], [arms[i].el, s * -0.04, -0.07, 0.01, 0.35], [arms[i].el, s * -0.07, -0.69, 0.064, 0.365], [L[i].kn, 0, -0.458, 0.053, 0.315]]; }))),
      orn: { head, back: torso, backZ: [-0.35, -0.35], backY: 1.0 },
      animate(a) {
        const w = a.walk * 0.7;
        L[0].hip.rotation.x = sin(w) * 0.45 * a.mv; L[1].hip.rotation.x = -sin(w) * 0.45 * a.mv;
        L[0].kn.rotation.x = max(0, sin(w)) * 0.5 * a.mv; L[1].kn.rotation.x = max(0, -sin(w)) * 0.5 * a.mv;
        arms[0].sh.rotation.x = -sin(w) * 0.3 * a.mv - a.wind * 2.6 + a.atk * 3.0;
        arms[1].sh.rotation.x = sin(w) * 0.3 * a.mv - a.wind * (a.throwing ? 3.0 : 2.6) + a.atk * 3.2;
        arms.forEach((A, i) => { A.sh.rotation.z = (i ? 1 : -1) * 0.07; A.el.rotation.x = -0.16 - 0.1 * abs(sin(w)) * a.mv - 0.25 * a.wind; });
        torso.rotation.x = 0.1 - a.wind * 0.3 + a.atk * 0.5 - a.flinch * 0.15; torso.rotation.z = 0.035 * sin(w) * a.mv; head.rotation.x = 0.03 * sin(a.t * 1.1) - 0.1 * a.wind;
        hips.position.y = 1.3 + abs(sin(w)) * 0.06;
        glow.scale.setScalar(0.085 * (1 + sin(a.t * 3) * 0.03));
      },
    };
  };

  // ================================================================ レイス
  // cloth: one thin sheet, P(u, v) = [x, y, z, how light], round (closed in u) or not; where hole(u, v) > 0 it has rotted through. The
  // weave runs along it (wu, wv: how many times over it)
  function cloth(nu, nv, P, hole, col, wu, wv, open) {
    const m = nu + 1, pos = [], sh = [], idx = [], uv = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = P(i === nu && !open ? 0 : i / nu, j / nv); pos.push(q[0], q[1], q[2]); sh.push(q[3]); uv.push(i / nu * wu, j / nv * wv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; if (!hole || hole((i + 0.35) / nu, (j + 0.35) / nv) <= 0) idx.push(a, c, b); if (!hole || hole((i + 0.65) / nu, (j + 0.65) / nv) <= 0) idx.push(b, c, d); }
    // (what no longer hangs by anything has fallen off)
    if (hole) { const on = new Uint8Array(pos.length / 3), same = (v) => (open ? -1 : v % m === 0 ? v + nu : v % m === nu ? v - nu : -1), hold = (v) => { on[v] = 1; const w = same(v); if (w >= 0) on[w] = 1; }; for (let i = 0; i < m; i++) on[i] = 1; for (let c = 1; c;) { c = 0; for (let t = 0; t < idx.length; t += 3) { const k = on[idx[t]] + on[idx[t + 1]] + on[idx[t + 2]]; if (k && k < 3) { hold(idx[t]); hold(idx[t + 1]); hold(idx[t + 2]); c = 1; } } } for (let t = idx.length - 3; t >= 0; t -= 3) if (!on[idx[t]]) idx.splice(t, 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (!open) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * m, b = a + nu, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } }
    const c = new Float32Array(pos.length), o = [1, 1, 1], n = g.attributes.normal; for (let i = 0; i < pos.length / 3; i++) { col(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], n.getX(i), n.getY(i), n.getZ(i), o); for (let k = 0; k < 3; k++) c[i * 3 + k] = lin(o[k] * sh[i]); }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  }
  // grave linen: grey, stained in runs, black with mould where it is near the ground, worn pale along the folds
  const linen = (oy, oz, low) => (x, y, z, nx, ny, nz, o) => {
    const Y = y + oy, Z = z + (oz || 0), n = fbm(x * 5 + 3, Y * 3, Z * 5), r = vn(x * 13, Y * 1.7, Z * 13), k = 1.36 * (0.92 + 0.9 * (n - 0.5)) * (1 - 0.4 * c01((r - 0.52) * 4)) * (1 - 0.5 * ss(0.95, 0.1, Y) * (low === undefined ? 1 : low)) * (1 + 0.1 * ny), m = c01((fbm(x * 8, Y * 8 + 5, Z * 8) - 0.6) * 7);
    o[0] = k * (1 - 0.35 * m); o[1] = k * 0.98 * (1 - 0.28 * m); o[2] = k * 0.93 * (1 - 0.4 * m);
  };
  const oldBone = (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 30, y * 22, z * 30), k = 0.8 - 0.5 * c01(n * 1.5 - 0.35); o[0] = k; o[1] = k * 0.93; o[2] = k * 0.8; };
  const wraithGeo = slow('wraith', function* () {
    const S = SS(), Gm = {}, TAU = PI * 2;
    // how wide the shroud is at a height (the body's), and its folds
    const K = [[0.44, 0.12, 0.11], [0.35, 0.33, 0.175], [0.2, 0.335, 0.215], [-0.1, 0.262, 0.2], [-0.4, 0.29, 0.24], [-0.7, 0.36, 0.31], [-1.1, 0.46, 0.42]];
    const wide = (y) => { let i = 0; while (i < K.length - 2 && y < K[i + 1][0]) i++; const k = sm(c01((y - K[i][0]) / (K[i + 1][0] - K[i][0]))); return [lerp(K[i][1], K[i + 1][1], k), lerp(K[i][2], K[i + 1][2], k)]; };
    const folds = (a, y, s) => { const w = 0.9 * sin(y * 1.7 + s) + 0.5 * sin(a * 2 + s); return (1 - abs(sin(a * 4.5 + w))) * 1.25 - 0.55 + 0.45 * sin(a * 9 + 2.1 * w + s * 3); };
    const sheet = (nu, nv, top, bot, out, amp, s, tear, wu, wv, oy) => {
      const end = (u) => bot(u) , P = (u, v) => { const a = u * TAU, y = lerp(top, end(u), v), w = wide(y), k = amp(y), f = folds(a, y, s), r = 1 + k * f, sx = sin(a), cz = cos(a); return [sx * (w[0] + out) * r, y - 0.03 * abs(sx) * c01((y - 0.2) * 6), cz * (w[1] + out) * r - 0.05 * c01((0.1 - y) / 1.2), 0.46 + 0.66 * c01(0.5 + f * 0.6)]; };
      return cloth(nu, nv, P, (u, v) => { const a = u * TAU, y = lerp(top, end(u), v); return tear(a, y, v); }, linen(oy, 0), wu, wv);
    };
    const saw = (u, n, s) => { const t = u * n, i = floor(t), f = t - i, h = hsh(i % n, s, 1), c = 0.25 + 0.5 * hsh(i % n, s, 2); return h * (1 - abs(f - c) / (f < c ? c : 1 - c)); };
    // the skirts (their joint at the height 0.1): long, thin, rotted through more and more toward the hem, and their hem in points
    yield; Gm.skirt = sheet(54, 22, 0.32, (u) => -0.56 - 0.46 * saw(u, 11, 3) - 0.12 * saw(u, 29, 4), 0, (y) => 0.05 + 0.11 * c01((0.25 - y) / 1.1), 1.3, (a, y, v) => (vn(sin(a) * 4.2 + 7, y * 1.5, cos(a) * 4.2) - 0.9 + 0.44 * c01((0.05 - y) / 0.85)) + (abs(((a + 0.42 + y * 0.25 + PI) % TAU) - PI) < 0.055 + 0.17 * c01(-0.1 - y) && y < 0.02 ? 1 : 0), 7, 5, 1.2).translate(0, -0.1, 0);
    // a mantle over the shoulders, torn off at every length
    yield; Gm.mantle = sheet(48, 11, 0.45, (u) => 0.1 - 0.34 * saw(u, 9, 7) - 0.1 * saw(u, 23, 8), 0.03, (y) => 0.06 + 0.15 * c01((0.38 - y) / 0.5), 4.1, (a, y) => vn(sin(a) * 4 + 1, y * 4.6, cos(a) * 4) - 0.84 + 0.12 * c01(0.1 - y), 6, 2, 1.2);
    // nobody in it: a column of dark that only shows through the holes
    Gm.dark = (() => { const g = cloth(14, 8, (u, v) => { const y = lerp(0.42, -0.72, v), w = wide(y), a = u * TAU, k = v > 0.8 ? 1 - (v - 0.8) * 3.6 : 1; return [sin(a) * w[0] * 0.8 * k, y, cos(a) * w[1] * 0.78 * k - 0.05 * c01((0.1 - y) / 1.2), 1]; }, null, flat(0.3, 0.3, 0.3), 1, 1); return g; })();
    // the hood: from the edge round the face back over the crown, a slack point behind; the edge hangs forward over the brow
    const hoodP = (out) => (u, v) => {
      const a = u * TAU, sa = sin(a), ca = cos(a), al = lerp(0.62, PI, v ** 0.9), s = sin(al), c = cos(al), up = c01(ca), dn = c01(-ca), rim = exp(-v * 14);
      const f = (0.62 - 1.25 * abs(sin(a * 2.5 + v * 3.2 + 0.4)) + 0.4 * sin(a * 11 + 2 + v * 4)) * (0.013 + 0.017 * s), jag = v === 0 ? 0.035 * (vn(a * 5, 3, 1) - 0.5) : 0;
      const x = sa * s * (0.232 + out + f), y = 0.015 + ca * s * (ca > 0 ? 0.268 + out + f : 0.29 + out + f), z = -0.03 + c * 0.23 + (c < 0 ? 0 : 0);
      const back = exp(-(((v - 0.62) / 0.2) ** 2)) * up ** 2; return [x * (1 - 0.16 * rim * up), y - 0.028 * rim * up + 0.075 * back - 0.05 * dn * s * v, z + 0.075 * rim * up + jag - 0.035 * rim * dn - 0.15 * back - out * c, 0.6 + 0.5 * c01(0.5 + f * 22) + 0.14 * rim];
    };
    yield; Gm.hood = cmerge([cloth(40, 13, hoodP(0), (u, v) => (v > 0.3 && cos(u * TAU) < 0.5 && vn(sin(u * TAU) * 3.5, cos(u * TAU) * 3.5 + 4, v * 6) > 0.8 ? 1 : 0), linen(1.75, 0, 0), 5, 2),
      // (a strip of it come away from the brow, hanging across the dark)
      cloth(3, 8, (u, v) => [-0.085 + 0.045 * (u - 0.5) * (1 - v * 0.7) * 2 + 0.025 * sin(v * 5), 0.17 - 0.33 * v, 0.2 - 0.02 * v + 0.012 * sin(v * 9 + u * 3), 0.85], null, linen(1.75, 0, 0), 0.5, 1.5, true)]);
    // (the dark in it goes back a long way: a hollow, not a face)
    Gm.hollow = (() => { const g = new THREE.SphereGeometry(1, 14, 9); g.scale(0.19, 0.235, 0.17); g.translate(0, -0.005, -0.045); return paint(g, flat(0.22, 0.22, 0.22)); })();
    Gm.eyes = cmerge([-1, 1].map((s) => { const g = new THREE.SphereGeometry(0.0085, 7, 5); g.scale(1.3, 0.75, 0.8); g.translate(s * 0.048, 0.012, 0.128 + (s > 0 ? 0.004 : 0)); return paint(g, flat(1, 1, 1)); }));
    // the edge of a jaw, all there is to be seen of what it was
    yield; Gm.jaw = yield* sculpt((x, y, z) => {
      const ax = abs(x); let d = S.chain(ax, y, z, [[0.074, -0.028, 0.03], [0.07, -0.098, 0.045], [0.044, -0.135, 0.115], [0.0, -0.146, 0.142]], 0.0155, 0.0165, 0.01);
      if (d < 0.05) { for (let i = 0; i < 4; i++) { const a = 0.008 + i * 0.0135, zz = 0.144 - i * i * 0.0036; if (i === 1 && x > 0) continue; d = min(d, S.cone(ax, y, z, a, -0.134 + i * 0.002, zz, a, -0.107 + 0.003 * i, zz + 0.002, 0.0058, 0.0035)); } d += 0.004 * (vn(x * 60, y * 60, z * 60) - 0.5); }
      return d;
    }, [-0.1, -0.175, 0.0], [0.1, 0.0, 0.17], 0.0088, oldBone, 5, 620, 0.02);
    // a sleeve: hangs from the arm in a long torn drape
    yield; Gm.sleeveR = cloth(20, 10, (u, v) => { const a = u * TAU, dn = c01(-cos(a)) ** 0.8, len = 0.43 + dn * 0.36 + 0.1 * saw(u, 8, 11) * (0.4 + dn), y = 0.07 - len * v, r = 0.082 + 0.058 * v + 0.019 * (1 - 1.7 * abs(sin(a * 2.5 + v * 2))) * (0.4 + v), top = c01(1 - v * 5); return [sin(a) * r * (1 - 0.35 * top), y - 0.02 * top, cos(a) * (r + 0.05 * v * dn) - 0.045 * v * dn + 0.02 * v, 0.5 + 0.62 * (1 - abs(sin(a * 2.5 + v * 2)))]; }, (u, v) => vn(u * 9, min(v, 0.5) * 5, 3) - 0.9 + 0.3 * v, linen(1.4, 0, 0.6), 3, 2);
    Gm.sleeveL = flipX(Gm.sleeveR);
    // a hand: two bones of the arm, a wrist, five fingers far too long, sinew dried black on them
    const chain = (Q, r) => cmerge(Q.slice(1).map((b, i) => { const a = Q[i], last = i === Q.length - 2, e = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).multiplyScalar(1 / 3), f = 1 - 0.09 * i; return rod([a, [a[0] + e.x, a[1] + e.y, a[2] + e.z], [b[0] - e.x, b[1] - e.y, b[2] - e.z], b], last ? (u) => r * 0.95 * f * (1 - u) ** 0.7 + 0.0006 : (u) => r * f * (0.5 + 0.62 * (2 * u - 1) ** 6 + 0.22 * (2 * u - 1) ** 2), last ? 3 : 5, 4); }));
    const parts = []; for (const [x0, x1] of [[-0.022, -0.014], [0.02, 0.016]]) parts.push(rod([[x0 * 0.8, 0.36, -0.045], [x0 * 1.5, 0.2, -0.03], [x1, 0.01, 0]], (u) => 0.0105 * (0.8 + 0.7 * exp(-(((u - 1) / 0.13) ** 2)) + 0.5 * exp(-((u / 0.12) ** 2))), 8, 6));
    for (let i = 0; i < 5; i++) { const g = new THREE.IcosahedronGeometry(0.0125, 0); g.translate((i - 2) * 0.0115, -0.012 - (i % 2) * 0.014, 0.004 + 0.004 * (i % 3)); parts.push(g); }
    for (let i = 0; i < 4; i++) { const s = i - 1.5, L = [0.92, 1.06, 1.0, 0.82][i], x0 = s * 0.0125, x1 = s * 0.026, x2 = s * 0.037, c = 0.02 * hsh(i, 1, 5); parts.push(chain([[x0, -0.02, 0.004], [x1, -0.105 * L, 0.014], [x2, -0.195 * L, 0.05 + c], [x2 * 1.02, -0.268 * L, 0.052 + c], [x2 * 1.0, -0.322 * L, 0.02 + c], [x2 * 0.98, -0.385 * L, -0.03 + c]], 0.0105)); }
    parts.push(chain([[-0.02, -0.02, 0.006], [-0.056, -0.065, 0.03], [-0.074, -0.125, 0.058], [-0.066, -0.175, 0.062], [-0.05, -0.225, 0.045]], 0.0105));
    yield; Gm.handR = cmerge(parts.map((g) => paint(g, (x, y, z, nx, ny, nz, o) => { oldBone(x, y, z, nx, ny, nz, o); const t = c01((-0.29 - y) * 12) * 0.55 + c01((vn(x * 50, y * 14, z * 50) - 0.55) * 4) * 0.5; for (let i = 0; i < 3; i++) o[i] *= 1 - min(0.8, t); }, 6)));
    Gm.handL = flipX(Gm.handR);
    // the shreds of the hem, each its own length, drawn out to a thread (their joint at the hem, turned to face outward)
    for (let i = 0; i < 4; i++) Gm['rag' + i] = cmerge([0, 1, 2].map((j) => { const L = (0.3 + 0.24 * hsh(i, j, 3)) * (j === 1 ? 1.1 : 0.75), w = 0.03 + 0.03 * hsh(i, j, 4), x0 = (j - 1) * 0.095 + 0.03 * (hsh(i, j, 5) - 0.5), p = hsh(i, j, 6) * 6, y0 = 0.46 - 0.1 * hsh(i, j, 7); return cloth(3, 11, (u, v) => [x0 + (u - 0.5) * 2 * w * (1 - v) ** 0.75 * (1 + 0.3 * sin(v * 17 + p)) + 0.035 * v * sin(v * 5 + p), y0 - (L + y0) * v, 0.022 * sin(v * 7 + p + u * 1.4) - 0.17 * (1 - v) ** 1.3 + 0.07 * v * v - 0.02 + (j - 1) * (j - 1) * -0.03, 0.75 + 0.3 * u], (u, v) => vn(u * 3 + i * 7, v * 8, j * 5) - 0.83, linen(0.2, 0, 0.75), 1, 3, true); }));
    return named(Gm);
  });
  const wraithMarks = () => gk('wraith|T', () => { const Gm = wraithGeo(); return {
    back: Gm.mantle, head: Gm.hood, s: 1, spine: [[0, 0.36, -0.2], [0.02, 0.24, -0.25], [-0.02, 0.12, -0.25], [0.02, 0.0, -0.24]], side: [[-0.3, 0.36, -0.02], [0.3, 0.36, -0.02]],
    horns: [-1, 1].map((s) => ({ p: [[s * 0.13, 0.2, 0.0], [s * 0.24, 0.29, 0.01], [s * 0.34, 0.42, -0.04], [s * 0.33, 0.56, -0.12], [s * 0.26, 0.64, -0.17]], r: 0.032 })),
    seams: [[[0.02, 0.38, -0.2], [-0.03, 0.25, -0.26], [0.03, 0.1, -0.25], [0, -0.05, -0.24]], [[0.2, 0.36, 0.1], [0.14, 0.2, 0.25], [0.2, 0.05, 0.22]], [[-0.24, 0.36, 0.08], [-0.17, 0.22, 0.25], [-0.1, 0.05, 0.26]]],
    mask: (x, y, z) => (z > 0.02 && y > 0.05 ? 1.0 - abs(x) * 5 : -1),
  }; });
  // an elemental core: the same foe's bones (joints, blows, falls), a lump of split crystal hanging in the air with pieces of itself round it
  const coreGeo = () => gk('core', () => {
    const Gm = {}, C = (hot) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 9, y * 9, z * 9), cr = c01(1 - abs(vn(x * 8, y * 8 + 4, z * 8) - 0.5) / 0.05), q = hot ? c01(hypot(x, y - 0.12, z) / 0.42) : 0.8, k = (0.28 + 0.75 * q * q + 0.5 * (n - 0.5) + 0.12 * ny) * (1 - 0.4 * cr); o[0] = o[1] = o[2] = max(0.08, k); };
    const cry = (h, r, seed, p, rot) => { const a = shard(h, r, seed), b = shard(h * 0.42, r * 0.96, seed + 1); b.rotateX(PI); return xf(cmerge([a, b]), p, rot); };
    const cluster = [cry(0.56, 0.15, 201, [0.0, 0.03, 0], [0.1, 0.2, 0.08]), cry(0.5, 0.1, 204, [0.0, -0.03, 0], [PI - 0.12, 0.2, 0.1])], E3 = new THREE.Matrix4(); for (let i = 0; i < 13; i++) { const a = i * 2.39996, y = 0.8 - 1.6 * i / 12, r = sqrt(1 - y * y), l = 0.2 + 0.2 * hsh(i, 2, 201) - 0.06 * abs(y), g = shard(l, 0.05 + 0.045 * hsh(i, 3, 201), 210 + i * 3); Q4.setFromUnitVectors(UP, V(cos(a) * r, y, sin(a) * r)); g.applyMatrix4(E3.compose(V(cos(a) * r * 0.085, y * 0.17, sin(a) * r * 0.085), Q4, V(1, 1, 1))); cluster.push(g); }
    Gm.body = paint(xf(cmerge(cluster), [0, 0.12, 0]), C(1), 3); Gm.head = paint(cmerge([cry(0.2, 0.075, 251, [0, 0.03, 0], [0.12, 0, -0.1]), cry(0.13, 0.05, 254, [0.06, -0.02, 0.02], [0, 0, -0.7]), cry(0.12, 0.045, 257, [-0.06, -0.03, 0.01], [0.2, 0, 0.8])]), C(1), 3);
    Gm.arm = paint(cmerge([cry(0.26, 0.055, 261, [0, 0.0, 0], [PI, 0, 0.06]), cry(0.13, 0.034, 264, [0.05, -0.05, 0.02], [PI, 0, 0.5])]), C(0), 3); Gm.bit = paint(cry(0.13, 0.036, 271, [0, 0, 0], [0.4, 0, 0.3]), C(0), 3);
    Gm.heart = paint(new THREE.IcosahedronGeometry(1, 1), flat(1, 1, 1));
    return named(Gm);
  });
  // a very dark cloth is given a little of its light back, or its folds are not to be seen
  const lift = (m) => { const c = m.color, l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; c.multiplyScalar(lerp(2.3, 1, c01(l / 0.13))); return m; };
  function coreBody(root, M, opts) {
    // (its colour is the element's own light and shade, not enemies.js's glow over the whole of it: only the heart of it is alight)
    if (Object.prototype.hasOwnProperty.call(M.skin, 'onBeforeCompile')) { delete M.skin.onBeforeCompile; delete M.skin.customProgramCacheKey; }
    const Gm = shapes(opts, coreGeo), st = coat(M.skin, 'ice', { roughness: 0.26, transparent: false, opacity: 1 }); st.color.multiplyScalar(0.62); st.emissive.copy(st.color).multiplyScalar(0.05); if (M.orn) { M.mark = M.orn; M.orn = null; }
    const body = joint(root, 0, 1.2, 0); put(body, Gm.body, st, 0, -0.04, 0, 0, 0, 0, 1.3);
    const head = joint(body, 0, 0.55, 0.05); put(head, Gm.head, st, 0, 0.14, -0.05, 0, 0, 0, 1.25);
    gaze(M.eye, 1.6, 2.8, 0.0); const heart = put(body, Gm.heart, M.eye, 0, 0.12, 0, 0, 0, 0, 0.18); still(heart);
    const rags = []; for (let i = 0; i < 8; i++) { const a0 = i / 8 * PI * 2, r = joint(body, cos(a0) * 0.42, -1.0, sin(a0) * 0.38); put(r, Gm.bit, st, 0, 0.72 + 0.3 * hsh(i, 1, 202), 0, i, i * 2, 0, 0.7 + 0.8 * hsh(i, 2, 202)); rags.push(r); }
    const arms = []; for (const s of [-1, 1]) { const sh = joint(body, s * 0.35, 0.25, 0.05); put(sh, Gm.arm, st, 0, 0.05, 0, 0, s, 0); const hand = joint(sh, 0, -0.55, 0.05); put(hand, Gm.bit, st, 0, 0.12, 0, 0.2, s, 0, 1.1); arms.push({ sh, hand }); }
    return { J: { body, head, rags, arms }, heart };
  }
  B.wraith = function (root, M, opts, def) {
    const core = !!(def && def.coreBurst); let Q, robe = null, sk = null;
    if (core) Q = coreBody(root, M, opts);
    else {
      const Gm = shapes(opts, wraithGeo), st = coat(lift(M.skin), 'wool', { roughness: 1, transparent: false, opacity: 1, side: THREE.DoubleSide }); nap(st, 0.12); coat(M.tooth, 'bone', { roughness: 0.8 }); gaze(M.eye, 1.3, 2.8, 0.009); const none = mkMat(M, { roughness: 1 }); none.color.set(0x010101);
      const body = joint(root, 0, 1.2, 0); robe = put(body, Gm.mantle, st); sk = joint(body, 0, 0.1, 0); put(sk, Gm.skirt, st); still(put(body, Gm.dark, none));
      const head = joint(body, 0, 0.55, 0.05); put(head, Gm.hood, st); still(put(head, Gm.hollow, none)); put(head, Gm.jaw, M.tooth, 0, 0.0, 0.0); still(put(head, Gm.eyes, M.eye));
      const rags = []; for (let i = 0; i < 8; i++) { const a0 = i / 8 * PI * 2, r = joint(body, cos(a0) * 0.42, -1.0, sin(a0) * 0.38); put(r, Gm['rag' + (i * 3 % 4)], st, 0, 0, 0, 0, PI / 2 - a0, 0, [i % 2 ? -1 : 1, 0.9 + 0.25 * hsh(i, 1, 203), 1]); rags.push(r); }
      const arms = []; for (const s of [-1, 1]) { const sh = joint(body, s * 0.35, 0.25, 0.05); put(sh, s > 0 ? Gm.sleeveR : Gm.sleeveL, st); const hand = joint(sh, 0, -0.55, 0.05); put(hand, s > 0 ? Gm.handR : Gm.handL, M.tooth); arms.push({ sh, hand }); }
      Q = { J: { body, head, rags, arms } }; marks('wraith', wraithMarks, M, def, body, head, opts);
    }
    const { body, head, rags, arms } = Q.J;
    return {
      J: Q.J, h: 2.1, r: 0.45, hover: true,
      noCore: true, hits: balls(core ? [[head, 0, 0.05, -0.045, 0.253, 1], [body, 0, 0.11, 0.036, 0.38], [body, 0, 0.3, 0.045, 0.31], [body, 0, -0.31, 0.05, 0.12], [body, -0.28, -0.033, 0.147, 0.17], [body, 0.28, -0.033, 0.147, 0.17], [body, -0.15, 0.22, 0.028, 0.28], [body, 0.15, 0.22, 0.028, 0.28]] : [[head, 0, 0, 0, 0.253, 1], [body, 0, -0.08, 0.03, 0.33], [body, 0, -0.42, 0.02, 0.325], [body, 0, -0.78, -0.08, 0.28], [rags[2], 0, -0.067, -0.1, 0.15], [rags[7], 0, -0.129, 0.127, 0.138], [rags[3], 0, -0.162, -0.098, 0.15]].concat([0, 1].flatMap((i) => { const s = i ? 1 : -1; return [[body, s * 0.257, 0.025, 0.096, 0.23], [arms[i].sh, s * 0.015, -0.445, -0.053, 0.17]]; }))),
      orn: { head, back: body, backZ: [-0.2, -0.2], backY: 0.3 },
      animate(a) {
        const t = a.t; body.position.y = 1.2 + sin(t * 1.8) * 0.12;
        rags.forEach((r, i) => { r.rotation.x = sin(t * 3 + i) * 0.3 - a.mv * 0.4; });
        arms[0].sh.rotation.x = -0.3 - a.wind * 1.8 + a.atk * 2; arms[1].sh.rotation.x = -0.3 - a.wind * 1.8 + a.atk * 2;
        arms[0].sh.rotation.z = 0.14 - a.wind * 0.55; arms[1].sh.rotation.z = -0.14 + a.wind * 0.55;
        body.rotation.x = a.mv * 0.25 - a.flinch * 0.4;
        if (sk) { sk.rotation.x = 0.06 * sin(t * 1.5 - 0.7) + 0.13 * a.mv; sk.rotation.z = 0.05 * sin(t * 1.1); robe.rotation.y = 0.03 * sin(t * 0.9); arms.forEach((A, i) => { A.hand.rotation.x = 0.25 + 0.12 * sin(t * 1.4 + i * 1.9) - 0.5 * a.wind; }); }
        else { rags.forEach((r, i) => { const m = r.children[0]; m.position.y = 0.72 + 0.3 * hsh(i, 1, 202) + 0.16 * sin(t * 1.3 + i * 2.1); m.rotation.y = i * 2 + t * 0.9; }); head.rotation.y = 0.3 * sin(t * 0.7); Q.heart.scale.setScalar(0.18 * (1 + 0.12 * sin(t * 4))); }
      },
    };
  };

  // ================================================================ 胞子キノコ
  // the cap: how high its skin lies at an angle and a part of the way out (q 0..1), and how far out its rim is: it has gone slack and
  // hangs lower on one side; a piece of the rim is eaten away
  const RIM = (a) => 0.7 + 0.045 * sin(a * 3 + 1) + 0.028 * sin(a * 7 + 2.2) + 0.02 * sin(a * 13) - 0.17 * exp(-((((((a - 2.35) % 6.2832) + 9.4248) % 6.2832 - PI) / 0.34) ** 2)) * (0.8 + 0.4 * sin(a * 23));
  const CAPY = (a, q) => {
    const x = sin(a) * q, z = cos(a) * q, sag = 0.08 + 0.13 * c01(0.5 + 0.7 * sin(a + 2.0)) + 0.045 * sin(a * 3 + 0.6) + 0.11 * (vn(sin(a) * 3.1 + 5, cos(a) * 3.1, 4) - 0.5);
    return 0.29 - 0.33 * q ** 2.5 - sag * q ** 5 - 0.05 * exp(-(((x + 0.08) / 0.16) ** 2 + ((z - 0.05) / 0.14) ** 2)) + 0.085 * (fbm(x * 3.4 + 3, z * 3.4, 1) - 0.5) + 0.022 * (vn(x * 11, z * 11, 5) - 0.5) - 0.045 * ROT(x, z);
  };
  // the places where it has gone to rot: sunken, black, wet; a few, each of its own size, lying in no order: [x, z, how far across, how black]
  const SPOT = [[0.34, 0.42, 0.17, 1], [-0.46, 0.2, 0.11, 0.8], [0.08, -0.5, 0.2, 0.9], [-0.2, 0.7, 0.08, 1], [0.66, -0.16, 0.12, 0.7], [-0.62, -0.42, 0.15, 1], [0.16, 0.1, 0.06, 0.9], [0.5, 0.68, 0.07, 0.8], [-0.12, 0.36, 0.045, 1], [0.4, -0.66, 0.06, 1]];
  const ROT = (x, z) => { let m = 0; for (const [a, b, r, k] of SPOT) { const dx = x - a, dz = z - b, d = hypot(dx, dz); if (d > r * 1.7) continue; const w = r * (1 + 0.55 * (vn(dx * 9 + a * 40, dz * 9 + b * 40, 7) - 0.5) + 0.3 * (vn(dx * 24 + b * 30, dz * 24, 9) - 0.5)); m = max(m, k * c01((w - d) / (0.35 * r))); } return m; };
  // each four-sided piece of a sheet is folded along the line that lies more evenly in colour: all of them folded the same way
  // would drag every stain into a slant
  const settle = (g) => { const x = g.index.array, c = g.attributes.color.array, d = (i, j) => abs(c[i * 3] - c[j * 3]) + abs(c[i * 3 + 1] - c[j * 3 + 1]) + abs(c[i * 3 + 2] - c[j * 3 + 2]); for (let t = 0; t + 5 < x.length; t += 6) { const a = x[t], q = x[t + 1], b = x[t + 2], e = x[t + 5]; if (d(a, e) < d(b, q)) { x[t + 2] = e; x[t + 3] = a; x[t + 4] = e; x[t + 5] = b; } } return g; };
  const shroomGeo = slow('mushroom', function* () {
    const S = SS(), Gm = {}, TAU = PI * 2, U3 = [0.75, 0.42, 0.75];
    const capCol = (under) => (x, y, z, nx, ny, nz, o) => {
      const q = hypot(x, z) / 0.7, n = fbm(x * 7, y * 7, z * 7), f = vn(x * 34, y * 34, z * 34), a = Math.atan2(x, z);
      if (under) { const k = (0.62 - 0.35 * c01(1.1 - q)) * (0.7 + 0.6 * vn(a * 40, q * 3, 1)); o[0] = k * 0.85; o[1] = k * 0.74; o[2] = k * 0.62; return; }
      const rot = ROT(x / 0.7, z / 0.7), burn = ss(0.86 - 0.3 * vn(x * 5 + 7, z * 5, 3), 1.02, q), pale = c01((vn(x * 11 + 2, y * 11, z * 11) - 0.6) * 5) * (1 - rot);
      let k = 1.14 + 0.5 * (n - 0.5) + 0.3 * (f - 0.5) - 0.16 * (1 - q);
      // (the crust has split as the cap spread: rings round the crown, none of them whole)
      for (let i = 0; i < 4; i++) { const e = abs(q - (0.27 + 0.18 * i + 0.09 * (vn(x * 3 + i * 9, z * 3, 5) - 0.5))); if (e < 0.05) k *= 1 - 0.42 * (1 - e / 0.05) * c01((vn(sin(a) * 2.6 + i * 5, cos(a) * 2.6, i) - 0.42) * 6); }
      k *= 1 - 0.78 * rot; k *= 1 - 0.42 * burn;
      let r = k * 0.84, g = k * 0.98, b = k * 0.98; const p = pale * 0.7 * (1 - 0.6 * burn); r = lerp(r, 1.15, p); g = lerp(g, 1.7, p); b = lerp(b, 1.6, p); o[0] = r; o[1] = g; o[2] = b;
    };
    const nu = 66, nv = 15, top = settle(cloth(nu, nv, (u, v) => { const a = u * TAU, q = max(0.004, v), R = RIM(a), cu = c01((q - 0.93) / 0.07); return [sin(a) * R * q * (1 - 0.035 * cu), CAPY(a, q) - 0.02 * cu, cos(a) * R * q * (1 - 0.035 * cu), 1]; }, null, capCol(false), 1, 1));
    // (below: the flesh between the rim and the stalk, and the gills hung from it, close, uneven, some torn out)
    const low = (a, q) => CAPY(a, q) - 0.035 - 0.1 * (1 - q * q), under = cloth(54, 4, (u, v) => { const a = u * TAU, q = lerp(1.1, 0.14, v), R = RIM(a); return v ? [sin(a) * R * q, low(a, q), cos(a) * R * q, 1] : [sin(a) * R * 0.965, CAPY(a, 1) - 0.02, cos(a) * R * 0.965, 1]; }, null, capCol(true), 1, 1);
    yield; const bl = []; for (let i = 0; i < 66; i++) { if (hsh(i, 1, 301) < 0.1) continue; const a = (i + 0.5 * hsh(i, 2, 301)) / 66 * TAU, R = RIM(a), w = 0.6 * (hsh(i, 3, 301) - 0.5), q1 = i % 2 ? 0.2 : 0.42, d = 0.05 + 0.03 * hsh(i, 4, 301); bl.push(cloth(4, 1, (u, v) => { const q = lerp(0.9, q1, u), e = a + 0.1 * w * sin(u * 3), dp = v * d * (0.35 + 0.9 * sin(PI * min(1, u * 1.1 + 0.08))); return [sin(e) * R * q, low(e, q) - dp + 0.006, cos(e) * R * q, v ? 1.25 : 0.55]; }, null, capCol(true), 1, 0.3, true)); }
    yield; Gm.cap0 = cmerge([top, under].concat(bl)); Gm.cap = unscale(Gm.cap0.clone(), ...U3);
    // what runs off the rim: black slime in strings, a drop at the end of each
    const dr = []; for (let i = 0; i < 17; i++) { const a = i * 2.39996 + 0.4 * hsh(i, 1, 311), R = RIM(a) * 0.965, y = CAPY(a, 1) - 0.01, L = 0.07 + 0.4 * hsh(i, 2, 311) ** 2.2, x = sin(a) * R, z = cos(a) * R, r0 = 0.02 + 0.014 * hsh(i, 3, 311), e = 0.011 + 0.008 * hsh(i, 4, 311), g = new THREE.SphereGeometry(e, 5, 4); dr.push(rod([[x * 0.95, y + 0.03, z * 0.95], [x, y - 0.02, z], [x, y - L * 0.55, z], [x, y - L, z]], (u) => lerp(r0, 0.0032, min(1, u * 2.2) ** 0.6) + 0.004 * u * u, 5, 4)); g.scale(0.9, 1.5, 0.9); g.translate(x, y - L - e * 0.6, z); dr.push(g); }
    for (let i = 0; i < 9; i++) { const a = i * 1.7 + 0.8, q = 0.3 + 0.5 * hsh(i, 5, 311), R = RIM(a), g = new THREE.SphereGeometry(0.016 + 0.018 * hsh(i, 6, 311), 6, 4); g.scale(1.2, 0.5, 1); g.translate(sin(a) * R * q, CAPY(a, q) + 0.004, cos(a) * R * q); dr.push(g); }
    yield; Gm.drip = unscale(cmerge(dr.map((g) => paint(g, (x, y, z, nx, ny, nz, o) => { const k = 0.8 + 0.6 * vn(x * 20, y * 12, z * 20); o[0] = o[1] = o[2] = k; }))), ...U3);
    // the stalk: pulled fibres, swollen and black at the foot, split down the front to a wet hollow
    const ax = (y) => [0.028 * sin(y * 5 + 0.4) - 0.01, 0.022 * cos(y * 4)], SR = (y) => 0.135 + 0.085 * exp(-(((y - 0.06) / 0.2) ** 2)) + 0.05 * ss(0.82, 1.04, y) - 0.012 * exp(-(((y - 0.72) / 0.14) ** 2)), gash = (y) => 0.02 * sin(y * 13 + 1);
    yield; Gm.stem = yield* sculpt((x, y, z) => {
      const A = ax(y), X = x - A[0], Z = z - A[1], r = hypot(X, Z), a = Math.atan2(X, Z); let d = (r - SR(y)) * 0.86; d = S.smax(d, -(y + 0.09 + 0.02 * sin(a * 3)), 0.05); d = max(d, y - 1.02);
      if (d < 0.05) {
        d += 0.0065 * sin(a * 11 + 4 * sin(y * 3) + 6 * vn(X * 9, y * 2, Z * 9)) + 0.014 * (fbm(X * 9, y * 4, Z * 9) - 0.5);
        const gx = (x - gash(y)) , w = S.ell(gx, y, z, 0, 0.36, 0.17, 0.047, 0.225, 0.13); d = S.smin(d, abs(w) - 0.004 + (w < 0 ? 0.03 : 0), 0.03); d = S.smax(d, -w, 0.012);
        for (const [cx, cy, cr] of [[0.75, 0.3, 0.035], [-1.2, 0.5, 0.028], [2.4, 0.2, 0.04], [-2.3, 0.62, 0.03], [1.5, 0.63, 0.022]]) d = S.smin(d, S.sph(X, y, Z, sin(cx) * SR(cy) * 0.95, cy, cos(cx) * SR(cy) * 0.95, cr), 0.02);
      }
      return d;
    }, [-0.3, -0.13, -0.3], [0.3, 1.05, 0.3], 0.0245, (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 9, y * 5, z * 9), st = vn(x * 38, y * 5, z * 38), in0 = c01(1 - S.ell(x - gash(y), y, z, 0, 0.36, 0.17, 0.047, 0.225, 0.13) / 0.012) , foot = ss(0.24, -0.06, y);
      let k = 1.12 + 0.6 * (n - 0.5) + 0.36 * (st - 0.5); k *= 1 - 0.52 * foot; let r = k, g = k * (0.98 - 0.05 * n), b = k * 0.9; const br = c01((vn(x * 8 + 4, y * 4, z * 8) - 0.55) * 4) * 0.55; r *= 1 - 0.35 * br; g *= 1 - 0.55 * br; b *= 1 - 0.65 * br; r = lerp(r, 0.24, in0); g = lerp(g, 0.1, in0); b = lerp(b, 0.09, in0); o[0] = r; o[1] = g; o[2] = b;
    }, 2.4, 2000, 0.05);
    yield; const pale = (k0) => (x, y, z, nx, ny, nz, o) => { const k = k0 * (0.85 + 0.4 * vn(x * 30, y * 10, z * 30)) * (1 - 0.55 * ss(0.12, -0.3, y)); o[0] = k; o[1] = k * 0.97; o[2] = k * 0.86; };
    const wire = (P, r, n) => rod(P, () => r, n || 5, 3), sk = [];
    // (threads across the split; the mould's webs from the stalk to the ground and about it)
    for (let i = 0; i < 9; i++) { const y = 0.2 + 0.036 * i + 0.012 * hsh(i, 1, 321), w = 0.05 * sin(PI * c01((y - 0.14) / 0.45)), g = gash(y); sk.push(wire([[g - w - 0.012, y + 0.02 * (hsh(i, 2, 321) - 0.5), 0.165], [g, y - 0.012 - 0.02 * hsh(i, 3, 321), 0.155], [g + w + 0.012, y + 0.05 * (hsh(i, 4, 321) - 0.5), 0.165]], 0.0028 + 0.002 * hsh(i, 5, 321), 4)); }
    for (let i = 0; i < 24; i++) { const a = i * 2.39996, y = 0.0 + 0.2 * hsh(i, 1, 331), r = SR(y) * 0.95, R = 0.24 + 0.24 * hsh(i, 2, 331), b = a + 0.7 * (hsh(i, 3, 331) - 0.5), A = ax(y); sk.push(wire([[sin(a) * r + A[0], y, cos(a) * r + A[1]], [sin(b) * lerp(r, R, 0.2), y * 0.35 - 0.17, cos(b) * lerp(r, R, 0.2)], [sin(b) * R, -0.292, cos(b) * R]], 0.0018 + 0.0026 * hsh(i, 4, 331), 6)); }
    // (the veil: a ring of skin round the stalk, torn to rags)
    const veil = cloth(30, 5, (u, v) => { const a = u * TAU, h = hsh(floor(u * 9), 1, 341), A = ax(0.7), r = 0.125 + 0.115 * v ** 0.7 + 0.014 * sin(a * 7) * v, L = 0.1 + 0.14 * h * (1 - abs((u * 9) % 1 - 0.5) * 1.6); return [sin(a) * r + A[0], 0.725 - L * v ** 1.6 + 0.018 * sin(a * 2 + 1), cos(a) * r + A[1], (0.72 - 0.3 * v) * (0.75 + 0.45 * vn(u * 26, v * 2, 8))]; }, (u, v) => vn(u * 14, v * 2, 6) - 0.95 + 0.38 * v, pale(0.95), 2, 0.6);
    yield; Gm.stalk = cmerge([Gm.stem, veil].concat(sk.map((g) => paint(g, pale(1.12))))); delete Gm.stem;
    // what it may see with: a clot of wet black beads deep in the split, like spawn, a point of light far down in some of them
    yield; const bd = [], li = []; for (let i = 0; i < 12; i++) { const y = 0.29 + 0.235 * i / 12 + 0.02 * hsh(i, 2, 351), w = 0.038 * sin(PI * c01((y - 0.14) / 0.45)), r = 0.011 + 0.014 * hsh(i, 3, 351), x = gash(y) + (hsh(i, 1, 351) - 0.5) * 2 * w, z = 0.118 + 0.02 * hsh(i, 4, 351), g = new THREE.SphereGeometry(r, 7, 5); g.translate(x, y, z); bd.push(paint(g, flat(0.9, 0.9, 0.9))); if ([1, 4, 5, 8, 10].includes(i)) { const e = new THREE.SphereGeometry(r * 0.34, 6, 4); e.translate(x + 0.001, y + r * 0.1, z + r * 0.8); li.push(paint(e, flat(1, 1, 1))); } }
    Gm.beads = cmerge(bd); Gm.eyes = cmerge(li);
    // the roots it goes on: two kinds of claw, thick and wrung, splitting where they take hold (outward is +z; their joint 0.3 up)
    for (const s of [1, 2]) {
      const R = [], w = (P, r, n) => R.push(rod(P, (u) => r * (1 - 0.8 * u) * (1 + 0.16 * sin(u * 21 + s)), n, 6)), j = (i) => (hsh(i, s, 361) - 0.5) * 0.05;
      w([[0, 0.12, -0.09], [j(1), 0.03, 0.04], [0.03 + j(2), -0.12, 0.15], [0.01, -0.24, 0.17], [j(3), -0.3, 0.27]], 0.062, 11); w([[0.01, -0.02, 0.08], [0.09, -0.13, 0.13], [0.13, -0.25, 0.12], [0.2, -0.3, 0.15]], 0.036, 8); w([[-0.01, -0.03, 0.07], [-0.08, -0.12, 0.14], [-0.11, -0.24, 0.17], [-0.17, -0.3, 0.25]], 0.034, 8); w([[0.02, -0.2, 0.16], [0.06, -0.27, 0.22], [0.09, -0.3, 0.3]], 0.02, 5); w([[-0.02, 0.02, 0.0], [-0.09, -0.12, 0.02], [-0.1, -0.29, 0.0]], 0.02, 6);
      Gm['root' + s] = cmerge(R.map((g) => paint(g, (x, y, z, nx, ny, nz, o) => { const k = (0.78 + 0.4 * (fbm(x * 14, y * 14, z * 14) - 0.5) + 0.3 * (vn(x * 50, y * 9, z * 50) - 0.5)) * (1 - 0.5 * ss(-0.12, -0.3, y)); o[0] = k; o[1] = k * 0.86; o[2] = k * 0.7; }, 2.4)));
    }
    return named(Gm);
  });
  const shroomMarks = () => gk('mushroom|T', () => { const Gm = shroomGeo(), at = (a, q) => [sin(a) * RIM(a) * q, CAPY(a, q), cos(a) * RIM(a) * q]; return {
    back: Gm.cap0, head: Gm.cap0, s: 1.25, un: [0.75, 0.42, 0.75], spine: [at(3.3, 0.15), at(2.8, 0.42), at(4.0, 0.6), at(1.2, 0.35)], side: [at(5.2, 0.55), at(0.4, 0.62)],
    horns: [-1, 1].map((s) => ({ p: [[s * 0.3, 0.12, 0.18], [s * 0.42, 0.28, 0.22], [s * 0.45, 0.45, 0.16], [s * 0.36, 0.6, 0.06]], r: 0.05 })),
    seams: [[at(0.3, 0.9), at(0.15, 0.55), at(1.5, 0.12), at(3.5, 0.45), at(3.3, 0.85)], [at(0.15, 0.5), at(0.9, 0.62), at(1.2, 0.9)], [at(5.6, 0.2), at(5.2, 0.55), at(5.5, 0.92)]],
    mask: (x, y, z, nx, ny) => (ny > 0.3 && y > -0.1 ? 1.4 - hypot(x - 0.05, z - 0.2) * 5.5 : -1),
  }; });
  B.mushroom = function (root, M, opts, def) {
    const Gm = shapes(opts, shroomGeo), st = coat(M.skin, 'leather-', { roughness: 0.78, side: THREE.DoubleSide }), pl = coat(M.sec, 'leather-', { roughness: 0.9, side: THREE.DoubleSide }), wet = mkMat(M, { roughness: 0.12 }); wet.color.copy(M.skin.color).multiplyScalar(0.22); st.normalScale.set(0.6, 0.6); { const c = st.color, l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; if (l < 0.03) c.lerp(new THREE.Color(0.3, 0.27, 0.36), (0.03 - l) / 0.28); } nap(st, 0.17); nap(pl, 0.17);
    const bead = mkMat(M, { roughness: 0.08 }); bead.color.set(0x0b0a09); gaze(M.eye, 1.2, 2.8, 0.011);
    const body = joint(root, 0, 0, 0), stem = joint(body, 0, 0.3, 0); put(stem, Gm.stalk, pl); still(put(stem, Gm.beads, bead)); still(put(stem, Gm.eyes, M.eye));
    const cap = joint(stem, 0, 0.95, 0), capM = put(cap, Gm.cap, st, 0, 0.1, 0, 0, 0, 0, [0.75, 0.42, 0.75]), drip = put(capM, Gm.drip, wet); still(drip);
    const roots = []; for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78, r = joint(body, cos(a) * 0.22, 0.3, sin(a) * 0.22); put(r, i % 2 ? Gm.root1 : Gm.root2, pl, -cos(a) * 0.1, 0, -sin(a) * 0.1, 0, PI / 2 - a, 0); roots.push(r); }
    marks('mushroom', shroomMarks, M, def, capM, capM, opts);
    return {
      J: { stem, cap, capM, roots }, h: 1.6, r: 0.6,
      noCore: true, hits: balls([[cap, 0, 0.12, 0, 0.3, 1]].concat([0.45, 0.39, 0.45, 0.43, 0.44, 0.44, 0.38].map((q, i) => [cap, q * cos(i / 7 * PI * 2), 0.06, q * sin(i / 7 * PI * 2), 0.265, 1]), [[stem, 0, 0.62, -0.01, 0.228], [stem, 0, 0.28, 0.005, 0.21], [stem, -0.1, -0.03, 0.01, 0.22], [stem, 0.1, -0.03, 0.01, 0.22]])),
      orn: { head: cap, back: cap, backZ: [0, 0], backY: 0.35 },
      animate(a) {
        roots.forEach((r, i) => { r.rotation.x = sin(a.walk + i * 1.6) * 0.5 * a.mv; });
        stem.rotation.z = sin(a.walk * 0.5) * 0.08 * a.mv + 0.02 * sin(a.t * 1.2); stem.rotation.x = 0.025 * sin(a.t * 0.9 + 1); cap.rotation.x = 0.05 + 0.035 * sin(a.t * 1.2 - 0.9) + 0.14 * a.flinch; cap.rotation.z = -0.07 + 0.035 * sin(a.t * 0.8);
        const sw = 1 + a.wind * 0.35 - a.atk * 0.2 + 0.018 * sin(a.t * 1.7);
        capM.scale.set(0.75 * sw, 0.42 * (2 - sw), 0.75 * sw);
        stem.position.y = 0.3 + abs(sin(a.walk)) * 0.05 * a.mv;
      },
    };
  };

  // ================================================================ スライム
  // the jelly: light gets in at its thin places and comes out again (bright at the rim, by whatever light falls on it; clouded and dark
  // where it is deep), and all of it trembles. t: its own clock (s), wb: how hard it shakes
  const JELLY_V = '#include <begin_vertex>\n  { vec3 jp = position * uJ.z; float jw = uJ.y * smoothstep(0.0, 0.5, jp.y + 0.55); transformed += (normal * (sin(jp.y * 9.0 + uJ.x * 2.6 + sin(jp.x * 5.0 + uJ.x)) * 0.6 + sin(jp.x * 11.0 - uJ.x * 3.3 + jp.z * 7.0) * 0.4)) * jw / uJ.z; }\n';
  const JELLY_F = '#include <opaque_fragment>\n  { float jn = clamp(abs(dot(geometryNormal, geometryViewDir)), 0.0, 1.0), jr = pow(1.0 - jn, 2.4); vec3 jc = max(diffuseColor.rgb, vec3(0.004)); vec3 jl = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / jc;\n    if (uJ.w > 0.5) gl_FragColor.a = opacity * smoothstep(0.12, 0.8, jn); else {\n'
    + '    gl_FragColor.rgb += min(jl, vec3(1.6)) * uJc * vColor * (0.10 + 1.15 * jr); gl_FragColor.a = clamp(mix(0.60, 0.96, jr) * (0.75 + 0.25 * opacity) + 0.35 * max(0.0, 0.35 - dot(vColor, vec3(0.3333))), 0.0, 1.0) * min(1.0, opacity * 1.3); } }\n';
  // (deep: the dark in the middle of it, which has no edge: it thins out to nothing toward its rim)
  function jelly(M, deep) {
    const m = M.skin.clone(), J = { value: new THREE.Vector4(0, deep ? 0 : 0.011, 1, deep ? 1 : 0) }, tint = { value: M.skin.color.clone().multiplyScalar(2.4) }, was = M.skin.onBeforeCompile, el = !deep && Object.prototype.hasOwnProperty.call(M.skin, 'onBeforeCompile');
    m.vertexColors = true; m.map = null; m.normalMap = null; m.roughnessMap = null; m.aoMap = null; m.roughness = 0.09; m.metalness = 0; m.transparent = true; m.opacity = 0.86; m.depthWrite = true;
    m.onBeforeCompile = (sh, r) => { if (el) was(sh, r); sh.uniforms.uJ = J; sh.uniforms.uJc = tint; sh.vertexShader = 'uniform vec4 uJ;\n' + sh.vertexShader.replace('#include <begin_vertex>', JELLY_V); sh.fragmentShader = 'uniform vec4 uJ;\nuniform vec3 uJc;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', JELLY_F); };
    m.customProgramCacheKey = () => (el ? 'fbJellyEl' : 'fbJelly'); M.all.push(m); return { m, J };
  }
  const slimeGeo = slow('slime', function* () {
    const S = SS(), Gm = {}, U3 = [0.62, 0.55, 0.62], smin = S.smin;
    const gob = Array.from({ length: 9 }, (_, i) => { const a = i * 0.698 + 0.4 * hsh(i, 1, 401), r = 0.47 + 0.13 * hsh(i, 2, 401); return [sin(a) * r, 0.03 + 0.05 * hsh(i, 3, 401), cos(a) * r, 0.13 + 0.08 * hsh(i, 4, 401)]; });
    const run = Array.from({ length: 8 }, (_, i) => { const a = i * 0.785 + 0.5 * hsh(i, 1, 411), y = 0.55 + 0.3 * hsh(i, 2, 411), l = 0.16 + 0.24 * hsh(i, 3, 411), r = 0.3 + 0.1 * (0.85 - y); return [sin(a) * r, y, cos(a) * r, sin(a) * (r + 0.12 + 0.2 * l), y - l, cos(a) * (r + 0.12 + 0.2 * l), 0.03 + 0.025 * hsh(i, 4, 411)]; });
    // a heap that has let itself down: a slumped crown, rolls of it sliding over each other, runs down its sides, a skirt of lobes
    yield; Gm.blob0 = yield* sculpt((x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.26, 0, 0.575, 0.36, 0.555);
      d = smin(d, tell(S, x, y, z, 0.05, 0.6, -0.03, TIP, 0.41, 0.35, 0.385), 0.1); d = smin(d, S.ell(x, y, z, -0.09, 0.88, 0.05, 0.225, 0.19, 0.22), 0.1); d = smin(d, S.ell(x, y, z, 0.27, 0.5, 0.2, 0.2, 0.15, 0.19), 0.06); d = smin(d, S.ell(x, y, z, -0.3, 0.42, 0.16, 0.2, 0.17, 0.2), 0.06);
      for (const q of gob) d = smin(d, S.ell(x, y, z, q[0], q[1], q[2], q[3], q[3] * 0.62, q[3]), 0.09);
      if (d < 0.32) { for (const q of run) d = smin(d, S.cone(x, y, z, q[0], q[1], q[2], q[3], q[4], q[5], q[6] * 0.6, q[6]), 0.085); d += 0.028 * (vn(x * 5.5, y * 5.5, z * 5.5) - 0.5); }
      return S.smax(d, -(y - 0.004), 0.02);
    }, [-0.8, -0.05, -0.8], [0.8, 1.14, 0.8], 0.052, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 4, y * 4 + 7, z * 4), k = 0.95 + 0.8 * (n - 0.5) - 0.3 * c01(0.35 - y) + 0.25 * ny; o[0] = k * 1.02; o[1] = k; o[2] = k * 0.9; }, 3, 2500);
    const drop = (g) => { g.translate(0, -0.55, 0); return unscale(g, ...U3); };
    // (air in it, close under the skin, in strings on their way up)
    const bub = []; for (let i = 0; i < 26; i++) { const a = hsh(i >> 2, 1, 421) * 6.28 + 0.25 * hsh(i, 2, 421), y = 0.14 + 0.78 * hsh(i, 3, 421), R = 0.86 * (y < 0.5 ? 0.5 : 0.5 - (y - 0.5) * 0.62) * (0.72 + 0.24 * hsh(i, 5, 421)), r = 0.01 + 0.027 * hsh(i, 4, 421) ** 2, g = new THREE.IcosahedronGeometry(r, r > 0.022 ? 1 : 0); g.translate(sin(a) * R, y, cos(a) * R); bub.push(paint(g, (x, y0, z, nx, ny, nz, o) => { const k = 0.35 + 1.3 * max(0, ny) ** 2; o[0] = o[1] = o[2] = k; })); }
    yield; Gm.bub = drop(cmerge(bub));
    // the dark of it: where it is deepest nothing is seen through it
    yield; Gm.murk = drop(yield* sculpt((x, y, z) => { let d = S.ell(x, y, z, 0.0, 0.24, -0.06, 0.4, 0.27, 0.36); d = smin(d, S.ell(x, y, z, 0.05, 0.55, -0.12, 0.235, 0.26, 0.21), 0.1); return d + 0.06 * (vn(x * 6, y * 6, z * 6) - 0.5); }, [-0.52, -0.1, -0.54], [0.52, 0.92, 0.4], 0.085, (x, y, z, nx, ny, nz, o) => { const k = 0.6 + 0.8 * (fbm(x * 6, y * 6, z * 6) - 0.4); o[0] = k; o[1] = k; o[2] = k * 0.8; }, 3, 420));
    // what lies round it on the floor: a film with a thick wet edge, drops of it
    yield; Gm.pool = cmerge([paint(cloth(48, 4, (u, v) => { const a = u * PI * 2, R = 0.76 + 0.1 * sin(a * 3 + 1) + 0.075 * sin(a * 5 + 3), q = [0.02, 0.6, 0.88, 0.97, 1][round4(v)]; return [sin(a) * R * q + 0.04, [0.012, 0.012, 0.022, 0.016, 0.002][round4(v)], cos(a) * R * q - 0.02, 1]; }, null, flat(1, 1, 1), 1, 1), flat(0.66, 0.66, 0.62))].concat([[0.82, 0.34, 0.09], [-0.78, -0.45, 0.075], [-0.3, 0.88, 0.06], [0.42, -0.84, 0.05], [0.95, 0.12, 0.035], [-0.9, 0.2, 0.03]].map(([x, z, r]) => { const g = new THREE.SphereGeometry(r, 9, 5, 0, PI * 2, 0, PI / 2); g.scale(1, 0.32, 0.9); g.translate(x, 0.001, z); return paint(g, flat(0.8, 0.8, 0.75)); })));
    // bones, eaten thin and stained: pitted, their ends gone soft
    let pit = () => 1; const eaten = (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 34, y * 34, z * 34), k = 0.95 - 0.75 * c01(n * 1.7 - 0.5); const dk = 1 - 0.8 * c01(-pit(x, y, z) / 0.004); o[0] = k * dk; o[1] = k * 0.95 * dk; o[2] = k * 0.74 * dk; };
    const long = (l, r, s) => paint(rod([[0, -l / 2, 0], [0.012 * s, -l / 6, 0.008], [-0.006, l / 6, 0.012 * s], [0, l / 2, 0]], (u) => r * (0.72 + 1.0 * exp(-((u / 0.09) ** 2)) + 0.85 * exp(-(((1 - u) / 0.1) ** 2)) + 0.2 * (vn(u * 14, s, 1) - 0.5)) * (u < 0.02 || u > 0.98 ? 0.55 : 1), 14, 7), eaten, 4);
    yield; Gm.femur = long(0.37, 0.018, 1); Gm.shank = long(0.29, 0.0135, 2); Gm.rib = paint(cmerge([0, 1, 2].map((i) => rod([[0, 0.05 - i * 0.055, -0.1], [0.085, 0.045 - i * 0.055, -0.05], [0.1, 0.02 - i * 0.055, 0.045], [0.045 - 0.02 * i, -0.01 - i * 0.055, 0.105]], (u) => 0.0085 * (1 - 0.55 * u), 9, 5))), eaten, 4);
    // a skull half gone: its crown eaten through on one side, no jaw to it
    pit = (x, y, z) => { const ax = abs(x); return min(S.ell(ax, y, z, 0.031, -0.004, 0.062, 0.0235, 0.0215, 0.046), S.cone(x, y, z, 0, -0.024, 0.062, 0, -0.045, 0.064, 0.006, 0.0135)) - 0.0035; };
    yield; Gm.skull = yield* sculpt((x, y, z) => {
      const ax = abs(x); let d = S.ell(x, y, z, 0, 0.02, -0.02, 0.073, 0.074, 0.09); d = smin(d, S.box(x, y, z, 0, -0.05, 0.036, 0.034, 0.03, 0.026, 0.016), 0.03); d = smin(d, S.ell(ax, y, z, 0.052, -0.03, 0.036, 0.022, 0.014, 0.026), 0.014);
      d = S.smax(d, -S.ell(ax, y, z, 0.031, -0.004, 0.07, 0.0235, 0.0215, 0.046), 0.005); d = S.smax(d, -S.cone(x, y, z, 0, -0.024, 0.066, 0, -0.045, 0.068, 0.006, 0.0135), 0.003); d = S.smax(d, -S.ell(x, y, z, 0.056, 0.074, -0.01, 0.034, 0.036, 0.042), 0.008); d = S.smax(d, -S.ell(x, y, z, 0.01, 0.02, -0.025, 0.055, 0.056, 0.07), 0.004);
      if (d < 0.03) { if (y < -0.055) d += 0.0035 * abs(sin(x * 210)); d += 0.005 * (vn(x * 55, y * 55, z * 55) - 0.5); }
      return d;
    }, [-0.09, -0.095, -0.125], [0.09, 0.105, 0.085], 0.0098, eaten, 5, 1100, 0.02); pit = () => 1;
    Gm.yolk = paint(new THREE.IcosahedronGeometry(1, 1), flat(1, 1, 1));
    yield; Gm.blob = drop(Gm.blob0.clone());
    return named(Gm);
  });
  const TIP = turn(0.1, 0.4, -0.2), round4 = (v) => Math.round(v * 4);
  const slimeMarks = () => gk('slime|T', () => { const Gm = slimeGeo(); return {
    back: Gm.blob0, head: Gm.blob0, s: 1.15, un: [0.62, 0.55, 0.62], lift: -0.55, spine: [[-0.05, 1.05, -0.05], [0.02, 0.9, -0.25], [0.08, 0.68, -0.4], [0.05, 0.4, -0.55]], side: [[-0.4, 0.62, 0.0], [0.42, 0.66, 0.05]],
    horns: [-1, 1].map((s) => ({ p: [[s * 0.12, 0.93, 0.12], [s * 0.24, 1.04, 0.2], [s * 0.36, 1.17, 0.2], [s * 0.4, 1.32, 0.12]], r: 0.042 })),
    seams: [[[-0.02, 1.05, 0.05], [0.1, 0.85, 0.3], [0.02, 0.6, 0.4], [0.14, 0.35, 0.55]], [[0.05, 1.0, -0.1], [-0.03, 0.75, -0.35], [0.08, 0.45, -0.5]], [[-0.3, 0.75, 0.1], [-0.42, 0.55, 0.2], [-0.5, 0.3, 0.3]]],
    mask: (x, y, z, nx, ny) => (y > 0.55 && z > 0.0 ? 1.2 - hypot(x + 0.05, y - 0.88) * 6 : -1),
  }; });
  B.slime = function (root, M, opts, def) {
    const Gm = shapes(opts, slimeGeo), jl = jelly(M), murk = jelly(M, true).m; murk.color.multiplyScalar(0.2); murk.opacity = 0.94; murk.roughness = 0.5; murk.depthWrite = false;
    const bone = coat(M.tooth, 'bone', { roughness: 0.55 }), air = coat(M.sec, null, { roughness: 0.1 }); air.color.copy(M.skin.color).multiplyScalar(3.2); gaze(M.eye, 0.9, 3.4, 0.027);
    const body = joint(root, 0, 0, 0), blob = put(body, Gm.blob, jl.m, 0, 0.55, 0, 0, 0, 0, [0.62, 0.55, 0.62]); blob.renderOrder = 1;
    still(put(blob, Gm.murk, murk)); still(put(blob, Gm.bub, air)); const pool = put(body, Gm.pool, jl.m, 0, 0.004, 0); still(pool);
    still(put(body, Gm.skull, bone, 0.13, 0.55, 0.235, -0.12, 0.0, 0.34, 1.7));
    const B3 = []; for (const [n, x, y, z, rx, rz] of [['femur', -0.27, 0.3, 0.24, 0.55, 1.15], ['shank', 0.3, 0.28, 0.3, -0.5, -0.75], ['rib', -0.17, 0.62, 0.17, 0.2, 0.5]]) { const j = joint(body, x, y, z); j.rotation.set(rx, 0, rz); still(put(j, Gm[n], bone)); B3.push(j); }
    const core = put(body, Gm.yolk, M.eye, -0.05, 0.74, 0.12, 0, 0, 0, 0.043); still(core);
    const face = joint(body, 0, 0.62, 0.45);
    marks('slime', slimeMarks, M, def, blob, blob, opts);
    const rest = body.children.filter((c) => c !== blob && c !== pool && c !== face).map((c) => [c, c.position.y, c.position.x]);
    return {
      J: { body, blob, face }, h: 1.1, r: 0.6,
      noCore: true, hits: balls([[body, 0, 0.604, 0.102, 0.2875, 1], [blob, 0, 0.3, 0.02, 0.29], [blob, 0, -0.228, -0.035, 0.49], [blob, 0, -0.46, 0.369, 0.35]].concat([-1, 1].flatMap((s) => [[blob, s * 0.544, -0.617, 0.202, 0.27], [blob, s * 0.315, -0.654, -0.598, 0.215], [blob, s * 0.117, -0.732, 0.783, 0.163]]))),
      orn: { head: face, back: body, backZ: [0, 0], backY: 0.95 },
      animate(a) {
        const s = sin(a.walk * 0.9), sq = 1 + s * 0.12 * a.mv + a.wind * 0.3 - a.atk * 0.2 + 0.018 * sin(a.t * 1.9), w = 1 / sqrt(sq);
        blob.scale.set(0.62 * w, 0.55 * sq, 0.62 * w); blob.position.y = 0.55 * sq;
        rest.forEach(([c, y, x], i) => { c.position.y = y * sq + 0.018 * sin(a.t * 1.3 + i * 1.9); c.position.x = x * w; });
        face.position.y = 0.62 * sq; body.rotation.z = sin(a.t * 2.2) * 0.05;
        jl.J.value.x = a.t; jl.J.value.y = 0.011 + 0.016 * a.mv + 0.014 * a.flinch + 0.012 * a.wind;
      },
    };
  };

  // ----------------------------------------------------------------
  const MINE = { gargoyle: [gargGeo, gargMarks], golem: [golemGeo, golemMarks], wraith: [wraithGeo, wraithMarks], mushroom: [shroomGeo, shroomMarks], slime: [slimeGeo, slimeMarks] };
  // a kind's shapes cut ahead for about ms: its body, its variants' marks, one after the other. False once there is nothing more to cut
  E.cutBody = function (plan, ms) {
    const K = MINE[plan], t = performance.now(); if (!K || GEO['all|' + plan]) return false;
    while (performance.now() - t < ms) {
      if (K[0].more()) continue; const k = Object.keys(GROW).find((n) => !GEO['mark|' + plan + '|' + n]); if (k) { grown(plan, K[1], k); continue; }
      if (plan === 'wraith') coreGeo(); GEO['all|' + plan] = true; return false;
    }
    return true;
  };
  // (how many such pieces of about 45 ms each takes: warmup.js W.later)
  E.bodyCuts = Object.assign(E.bodyCuts || {}, { gargoyle: 8, golem: 9, wraith: 3, mushroom: 5, slime: 4 });
  const bm0 = E.buildModel;
  E.buildModel = function (def, opts) {
    const m = bm0.call(this, def, opts); if (!def || !MINE[def.plan] || !m || !m.M) return m;
    if (m.M.mark) m.M.orn = m.M.mark; m.inner.traverse((o) => { if (o.isMesh && o.userData.still) o.castShadow = false; });
    // (the warm-up: with the plain one, one of its kind that is born with an element, whose surface is a shader of its own)
    if (opts && opts.raw && def.variant === 'normal' && !def.auFix) { const d = (G.ENEMIES || []).find((q) => q.plan === def.plan && q.auFix); if (d) m.group.add(this.buildModel(d, opts).group); }
    return m;
  };
})();
