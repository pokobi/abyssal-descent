'use strict';
// The bodies of five of the common foes (enemies.js B.<plan>), carved instead of put together out of balls and rods:
//   大コウモリ  a vampire bat the size of a dog: a barrel of matted fur, a folded leaf of a nose over needle teeth, great ribbed ears; its
//              wings one skin each, drawn from the flank over the long finger bones, that bellies out as it beats, torn along its edge
//   洞窟蜘蛛    a hunting spider: a shield furrowed from its middle, a swollen, sagging abdomen on a stalk, heavy hairy jaws with black
//              fangs, eight wet eyes; its legs jointed, thick at the thigh and drawn out to two claws, spread before and behind it
//   甲殻虫      a horned beetle: furrowed wing-cases that shut in a seam, a shield before them with a rolled rim, a low head under a horn,
//              toothed jaws, digging legs
//   大カマキリ  a mantis as tall as a man: a long keeled fore-body, a three-cornered head that is mostly eyes, veined wings laid over the
//              belly, the raptorial arms folded with their two rows of spines
//   大ミミズ    a worm out of the ground: one wet skin from end to end, ring after ring of unlike breadth, the pale saddle an earthworm has,
//              earth stuck to it; the end that bites a sleeve of flesh, row within row of teeth
// What they are made of is worked out once (gfx.js distance fields swept round a line, a colour at every corner) and shared by every one of
// the kind after; the same for what marks a variant, which grows out of the body's own surface. The joints, their names, what moves them
// (enemies.js, foemotion.js, foemoves*.js) and what a shot hits are as they were: how strong or how fast they are is not touched here.
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, PI = Math.PI, TAU = PI * 2;
  const { sin, cos, abs, min, max, sqrt, pow, floor, hypot, atan2 } = Math;
  const GX = () => G.GFX, SS = () => G.GFX.S;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), lerp = (a, b, k) => a + (b - a) * k, sm = (k) => k * k * (3 - 2 * k);
  const ss = (a, b, v) => sm(c01((v - a) / (b - a))), lin = (v) => pow(max(0, v), 2.2), bump = (v, c, w) => { const k = (v - c) / w; return Math.exp(-k * k); };

  // ---------------------------------------------------------------- noise (by place, never by dice: every body of a kind is the same)
  const hsh = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1440662683)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // (asked some hundred thousand times while a body is made: out of a table)
  const PT = new Uint8Array(1024), FT = new Float32Array(256);
  for (let i = 0; i < 256; i++) { PT[i] = i; FT[i] = hsh(i, 5, 9); } for (let i = 255; i > 0; i--) { const j = floor(hsh(i, 1, 7) * (i + 1)), t = PT[i]; PT[i] = PT[j]; PT[j] = t; } for (let i = 256; i < 1024; i++) PT[i] = PT[i & 255];
  const vn = (x, y, z) => {
    const i = floor(x), j = floor(y), k = floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k), K = k & 255, J = j & 255, a0 = PT[i & 255] + J, b0 = PT[(i + 1) & 255] + J;
    const p = PT[a0] + K, q = PT[a0 + 1] + K, r = PT[b0] + K, s = PT[b0 + 1] + K;
    const f0 = FT[PT[p]], f1 = FT[PT[r]], f2 = FT[PT[q]], f3 = FT[PT[s]], g0 = FT[PT[p + 1]], g1 = FT[PT[r + 1]], g2 = FT[PT[q + 1]], g3 = FT[PT[s + 1]];
    const m = f0 + (f1 - f0) * u, n = f2 + (f3 - f2) * u, o = g0 + (g1 - g0) * u, t = g2 + (g3 - g2) * u, x0 = m + (n - m) * v, x1 = o + (t - o) * v;
    return x0 + (x1 - x0) * w;
  };
  const fbm = (x, y, z) => vn(x, y, z) * 0.55 + vn(x * 2.1 + 7.3, y * 2.1, z * 2.1) * 0.3 + vn(x * 4.3, y * 4.3 + 3.1, z * 4.3) * 0.15;
  const dice = (seed) => { let s = (seed * 7919 + 17) % 2147483647; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

  // ---------------------------------------------------------------- the clay: corners with a normal, a colour (as seen: 1 is the stuff's own) and a place on the picture
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z), Q0 = new THREE.Quaternion(), A = v3(), Bv = v3(), C = v3(), D = v3();
  const mat = (p, r, s) => new THREE.Matrix4().compose(v3(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0), r ? new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])) : Q0, Array.isArray(s) ? v3(s[0], s[1], s[2]) : v3(s || 1, s || 1, s || 1));
  const MIRX = new THREE.Matrix4().makeScale(-1, 1, 1);
  const add3 = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const nrm = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // a line through the points, smoothed: at(u) -> [place, the way it goes]
  function line(pts, straight) {
    const P = []; if (straight || pts.length < 3) for (const p of pts) P.push(p); else {
      const n = pts.length - 1; for (let i = 0; i < n; i++) { const a = pts[max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[min(n, i + 2)]; for (let j = 0; j < 8; j++) { const t = j / 8, t2 = t * t, t3 = t2 * t; P.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3))); } }
      P.push(pts[n]);
    }
    const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
    const len = S[S.length - 1], q = (u) => { const s = c01(u) * len; let i = 1; while (i < S.length - 1 && S[i] < s) i++; const k = (s - S[i - 1]) / (S[i] - S[i - 1] || 1); return [0, 1, 2].map((c) => lerp(P[i - 1][c], P[i][c], k)); };
    return { len, at: (u) => { const e = 0.02, a = q(u - e), b = q(u + e); return [q(u), nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])]; } };
  }
  const O3 = [1, 1, 1];
  class Clay {
    constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; this.m = null; this.f = false; }
    at(m) { this.m = m || null; this.f = !!m && m.determinant() < 0; return this; }
    get count() { return this.p.length / 3; }
    vert(x, y, z, nx, ny, nz, r, g, b, u, w) {
      if (this.m) { A.set(x, y, z).applyMatrix4(this.m); x = A.x; y = A.y; z = A.z; A.set(nx, ny, nz).transformDirection(this.m); nx = A.x; ny = A.y; nz = A.z; }
      this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(lin(r), lin(g), lin(b)); this.u.push(u || 0, w || 0); return this.p.length / 3 - 1;
    }
    tri(a, b, c) { if (this.f) this.i.push(a, c, b); else this.i.push(a, b, c); }
    // rows of corners made into faces, the right way out
    skin(first, rows, cols) {
      const i0 = this.i.length, P = this.p, N = this.n;
      const quad = (a, b, c, d) => { const same = (q, r) => abs(P[q * 3] - P[r * 3]) + abs(P[q * 3 + 1] - P[r * 3 + 1]) + abs(P[q * 3 + 2] - P[r * 3 + 2]) < 1e-7; if (!same(a, b)) this.i.push(a, b, c); if (!same(c, d)) this.i.push(b, d, c); };
      for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = first + r * cols + c; quad(a, a + 1, a + cols, a + cols + 1); }
      // (which way they wind: against the corners' own normals, by the most of them)
      let s = 0; for (let t = i0; t < this.i.length; t += 3 * max(1, floor((this.i.length - i0) / 90))) { const [a, b, c] = [this.i[t] * 3, this.i[t + 1] * 3, this.i[t + 2] * 3], x = crs([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]); s += Math.sign(x[0] * (N[a] + N[b] + N[c]) + x[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + x[2] * (N[a + 2] + N[b + 2] + N[c + 2])); }
      if (s < 0) for (let t = i0; t < this.i.length; t += 3) { const q = this.i[t + 1]; this.i[t + 1] = this.i[t + 2]; this.i[t + 2] = q; }
      if (!this.nv) { this.nv = first + rows * cols; this.ni = this.i.length; } // (its own skin: what comes after is hair and limbs)
      return i0;
    }
    // The skin of a distance field as it is seen from a line inside it: rings of nv corners at nu steps along the line, the two ends closed by
    // c0 / c1 rings about the line's ends. Each corner is found by walking out from the line. col(o, x, y, z, nx, ny, nz, shade, u, a) gives its
    // colour (a: round it from the top); what lies in a hollow is darkened by the field itself.
    sweep(fn, pts, o) {
      const L = line(pts, o.straight), nu = o.nu, nv = o.nv, c0 = o.c0 ?? 3, c1 = o.c1 ?? 3, up = o.up || [0, 1, 0], eps = o.eps || 0.0012, first = this.p.length / 3, aoR = o.ao || 0.05, aoK = o.aoK ?? 0.7, k = o.uvk || 2.2;
      const R = []; for (let j = 0; j < c0; j++) R.push([0, -(1 - j / c0) * PI / 2]); for (let j = 0; j <= nu; j++) R.push([o.warp ? o.warp(j / nu) : j / nu, 0]); for (let j = 1; j <= c1; j++) R.push([1, j / c1 * PI / 2]);
      const around = max(1, Math.round((o.girth || 1) * k)); let along = 0, last = null;
      for (const [u, e] of R) {
        const [c, t] = L.at(u), side = nrm(crs(up, t)), u2 = crs(t, side), ce = cos(e), se = sin(e); let mx = 0, my = 0, mz = 0;
        const row = [];
        for (let j = 0; j <= nv; j++) {
          const a = (o.ang ? o.ang(j / nv) : (j / nv) * TAU) - PI, ca = cos(a) * ce, sa = sin(a) * ce, dx = u2[0] * ca + side[0] * sa + t[0] * se, dy = u2[1] * ca + side[1] * sa + t[1] * se, dz = u2[2] * ca + side[2] * sa + t[2] * se;
          let d = 0, x = c[0], y = c[1], z = c[2]; for (let q = 0; q < 22; q++) { const f = fn(x, y, z); if (abs(f) < eps || d > (o.far || 3)) break; d -= f * 0.96; if (d < 0) { d = 0; x = c[0]; y = c[1]; z = c[2]; break; } x = c[0] + dx * d; y = c[1] + dy * d; z = c[2] + dz * d; }
          const h = o.h || 0.004; let nx = fn(x + h, y, z) - fn(x - h, y, z), ny = fn(x, y + h, z) - fn(x, y - h, z), nz = fn(x, y, z + h) - fn(x, y, z - h); const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          const sh = 1 - aoK * (1 - c01(fn(x + nx * aoR, y + ny * aoR, z + nz * aoR) / aoR));
          O3[0] = O3[1] = O3[2] = 1; if (o.col) o.col(O3, x, y, z, nx, ny, nz, sh, u, a);
          row.push([x, y, z, nx, ny, nz, O3[0] * sh, O3[1] * sh, O3[2] * sh, j / nv * around]); if (j < nv) { mx += x / nv; my += y / nv; mz += z / nv; }
        }
        if (last) along += hypot(row[0][0] - last[0], row[0][1] - last[1], row[0][2] - last[2]) * 0.5 + hypot(mx - last[3], my - last[4], mz - last[5]) * 0.5; last = [row[0][0], row[0][1], row[0][2], mx, my, mz];
        for (const q of row) this.vert(q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8], q[9], along * k);
      }
      return this.skin(first, R.length, nv + 1);
    }
    // a tube along a line: rad(u, a) its radius (a: round it from the top), closed at both ends. flat: how thin it is across the top
    tube(pts, rad, o) {
      const L = line(pts, o.straight), nu = o.nu, nv = o.nv, first = this.p.length / 3, k = o.uvk || 2.2, fl = o.flat || 1; let side = null;
      const r0 = typeof rad === 'function' ? rad : () => rad, open0 = o.open0, open1 = o.open1, rows = [];
      const U1 = []; if (!open0) U1.push([0, 0]); for (let j = 0; j <= nu; j++) U1.push([o.warp ? o.warp(j / nu) : j / nu, 1]); if (!open1) U1.push([1, 0]);
      let gir = 0; for (let j = 0; j < 5; j++) gir = max(gir, r0(j / 4, 0)); const around = max(1, Math.round(gir * TAU * k));
      for (const [u, on] of U1) {
        const [c, t] = L.at(u); if (!side) side = nrm(crs(o.up || (abs(t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]), t)); { const d = side[0] * t[0] + side[1] * t[1] + side[2] * t[2]; side = nrm(add3(side, t, -d)); }
        const u2 = crs(t, side), e = 0.02, row = [];
        for (let j = 0; j <= nv; j++) {
          const a = j / nv * TAU - PI, ca = cos(a), sa = sin(a), r = r0(u, a) * on, dr = on ? (r0(min(1, u + e), a) - r0(max(0, u - e), a)) / ((min(1, u + e) - max(0, u - e)) * L.len) : (u ? 9 : -9);
          const x = c[0] + (u2[0] * ca * fl + side[0] * sa) * r, y = c[1] + (u2[1] * ca * fl + side[1] * sa) * r, z = c[2] + (u2[2] * ca * fl + side[2] * sa) * r;
          const da = 0.06, dA = on ? (r0(u, a + da) - r0(u, a - da)) / (2 * da * max(1e-4, r)) : 0, ra = cos(a) / fl, rs = sin(a);   // (its slope round it, for ribs and keels)
          let nx = u2[0] * (ra + dA * sin(a)) + side[0] * (rs - dA * cos(a)) - t[0] * dr, ny = u2[1] * (ra + dA * sin(a)) + side[1] * (rs - dA * cos(a)) - t[1] * dr, nz = u2[2] * (ra + dA * sin(a)) + side[2] * (rs - dA * cos(a)) - t[2] * dr; const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          O3[0] = O3[1] = O3[2] = 1; if (o.col) o.col(O3, u, a, x, y, z, nx, ny, nz);
          this.vert(x, y, z, nx, ny, nz, O3[0], O3[1], O3[2], j / nv * around, u * L.len * k);
        }
        rows.push(row);
      }
      return this.skin(first, U1.length, nv + 1);
    }
    // a hair, a spine, a claw, a tooth: from p along d, l long, r thick at its root, drawn over to b; c0 .. c1 its colour. n: its corners' normal (a hair's: the skin's own)
    spike(p, d, l, r, o) {
      o = o || {}; const sd = o.sides || 3, sg = o.segs || 1, c0 = o.c0 || [0.4, 0.4, 0.4], c1 = o.c1 || c0, b = o.bend, first = this.p.length / 3, s0 = nrm(crs(abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d)), f0 = this.f, lk = o.flat || 1;
      let q = null; const put = (c, t, rr, u) => {
        const s = nrm(add3(s0, t, -(s0[0] * t[0] + s0[1] * t[1] + s0[2] * t[2]))), w = crs(t, s), k = [0, 1, 2].map((i) => lerp(c0[i], c1[i], u));
        for (let i = 0; i < sd; i++) { const a = i / sd * TAU + (o.turn || 0), x = cos(a) * lk, y = sin(a), n = o.n || [s[0] * x + w[0] * y + t[0] * r / l, s[1] * x + w[1] * y + t[1] * r / l, s[2] * x + w[2] * y + t[2] * r / l]; this.vert(c[0] + (s[0] * x + w[0] * y) * rr, c[1] + (s[1] * x + w[1] * y) * rr, c[2] + (s[2] * x + w[2] * y) * rr, n[0], n[1], n[2], k[0], k[1], k[2], i / sd, u * l * 4); }
      };
      const spot = (u) => { const c = add3(p, d, l * u); return b ? add3(c, b, l * u * u) : c; }, way = (u) => nrm(b ? add3(d, b, 2 * u) : d);
      for (let j = 0; j < sg; j++) { const u = j / sg; put(spot(u), way(u), r * (o.rad ? o.rad(u) : pow(1 - u, o.pow || 0.8)), u); }
      q = spot(1); const t = way(1), n = o.n || t, tip = this.vert(q[0], q[1], q[2], n[0], n[1], n[2], c1[0], c1[1], c1[2], 0.5, l * 4);
      for (let j = 0; j < sg - 1; j++) for (let i = 0; i < sd; i++) { const a = first + j * sd + i, c = first + j * sd + (i + 1) % sd; this.tri(a, c, a + sd); this.tri(c, c + sd, a + sd); }
      for (let i = 0; i < sd; i++) this.tri(first + (sg - 1) * sd + i, first + (sg - 1) * sd + (i + 1) % sd, tip);
      return q;
    }
    // a sheet between two edges (thin things seen from one side): pts(u, v) its places, n rows by m; two: a second face behind it, th thick
    sheet(f, n, m, o) {
      const first = this.p.length / 3, W = m + 1, e = 0.01;
      for (const s of o.two ? [1, -1] : [1]) for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const u = i / n, w = j / m, p = f(u, w), a = f(min(1, u + e), w), b = f(max(0, u - e), w), c = f(u, min(1, w + e)), d = f(u, max(0, w - e)), N = nrm(crs([a[0] - b[0], a[1] - b[1], a[2] - b[2]], [c[0] - d[0], c[1] - d[1], c[2] - d[2]])), q = s * (o.th || 0.002) * (i === n || j === 0 || j === m ? 0.15 : 0.5);
        O3[0] = O3[1] = O3[2] = 1; if (o.col) o.col(O3, u, w, p[0], p[1], p[2], s); this.vert(p[0] + N[0] * q, p[1] + N[1] * q, p[2] + N[2] * q, N[0] * s, N[1] * s, N[2] * s, O3[0], O3[1], O3[2], w * (o.uw || 1), u * (o.ul || 1));
      }
      this.skin(first, n + 1, W); if (o.two) this.skin(first + (n + 1) * W, n + 1, W);
    }
    // hairs over the faces laid from i0 to i1: n of them, by their share of the surface. f(p, n, rnd) -> null or [way, long, thick, root's colour, tip's colour, bend]
    hair(i0, i1, n, seed, f) {
      const P = this.p, N = this.n, I = this.i, S = []; let s = 0; i1 = i1 || I.length;
      for (let t = i0; t < i1; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x = crs([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]); s += hypot(x[0], x[1], x[2]); S.push(s); }
      const R = dice(seed), m = this.m, f0 = this.f; this.m = null; this.f = false; let made = 0;
      for (let q = 0; q < n * 4 && made < n; q++) {
        const w = R() * s; let lo = 0, hi = S.length - 1; while (lo < hi) { const h = (lo + hi) >> 1; if (S[h] < w) lo = h + 1; else hi = h; }
        const t = i0 + lo * 3; let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const k = 1 - u - v, g = (Q, j) => Q[I[t] * 3 + j] * k + Q[I[t + 1] * 3 + j] * u + Q[I[t + 2] * 3 + j] * v;
        const p = [g(P, 0), g(P, 1), g(P, 2)], nn = nrm([g(N, 0), g(N, 1), g(N, 2)]), h = f(p, nn, R); if (!h) continue;
        if (h[5]) this.spike(add3(p, nn, -0.003), nrm(h[0]), h[1], h[2], { c0: h[3], c1: h[4] || h[3], bend: h[5], segs: 2, n: nn });
        else { // (one narrow blade, seen from both sides, turned as it falls)
          const d = nrm(h[0]), o = add3(p, nn, -0.003), e = nrm(crs(d, nrm([R() - 0.5, R() - 0.5, R() - 0.5]))), w = h[2] * 0.95, a0 = h[3], b0 = h[4] || a0, q0 = this.vert(o[0] + e[0] * w, o[1] + e[1] * w, o[2] + e[2] * w, nn[0], nn[1], nn[2], a0[0], a0[1], a0[2], 0, 0), q1 = this.vert(o[0] - e[0] * w, o[1] - e[1] * w, o[2] - e[2] * w, nn[0], nn[1], nn[2], a0[0], a0[1], a0[2], 0.02, 0), q2 = this.vert(o[0] + d[0] * h[1], o[1] + d[1] * h[1], o[2] + d[2] * h[1], nn[0], nn[1], nn[2], b0[0], b0[1], b0[2], 0, 0.05);
          this.i.push(q0, q1, q2, q0, q2, q1);
        }
        made++;
      }
      this.m = m; this.f = f0; return this;
    }
    geo() {
      const g = new THREE.BufferGeometry(), n = this.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
      g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.computeBoundingSphere(); g.userData = { nv: this.nv, ni: this.ni }; return g;
    }
  }

  // ---------------------------------------------------------------- the stuffs
  // (a carapace: pits, a fine grain, wrinkles too small to carve; a wet hide: folds across it, pores, veins under it)
  if (G.GFX && G.GFX.EXSRC) {
    G.GFX.EXSRC.fb_shell = [512, 0.55, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 5., 2.), n2 = fbm(uv, 26., 3.), g = vnoise(uv * 190., 190., 5.), w = ridge(uv, 15., 6.);
  vec3 v = voro(uv, 58., 3.); float pit = smoothstep(.36, .14, v.x) * step(.4, v.z);
  h = .5 + (n2 - .5) * .2 + (g - .5) * .07 - pit * .2 + (w - .5) * .14;
  col = S(vec3(.82 + (n1 - .5) * .3 + (n2 - .5) * .16 - pit * .2));
  rough = .7 + (n1 - .5) * .4 + pit * .22 - (w - .5) * .1; metal = 0.;
}`];
    G.GFX.EXSRC.fb_wet = [512, 0.85, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 2.), n2 = fbm(uv, 30., 3.), f = fbmA(uv, vec2(6., 44.), 4.), f2 = fbmA(uv, vec2(14., 120.), 9.), ve = smoothstep(.8, .95, ridge(uv, 6., 7.));
  vec3 v = voro(uv, 90., 3.); float pore = smoothstep(.3, .1, v.x) * step(.6, v.z), soil = smoothstep(.54, .72, fbm(uv, 7., 12.) + (n2 - .5) * .3);
  h = .5 + (f - .5) * .55 + (f2 - .5) * .22 - pore * .12 + ve * .05 + soil * .1 * n2;
  col = S(vec3(.86 + (n1 - .5) * .24 + (f - .5) * .22 - pore * .12 - ve * .16) * (1. - soil * .5));
  rough = .3 + (n1 - .5) * .24 + (f2 - .5) * .2 + soil * .6; metal = 0.;
}`];
  }
  const tex = (n) => (GX().tex ? GX().tex(n) : null);
  function coat(m, name, o) {
    const t = name ? tex(name) : null; m.vertexColors = true; m.metalness = 0; m.emissive.set(0); m.emissiveIntensity = 1; m.normalScale.set(1, 1); Object.assign(m, o || {});
    m.map = t ? t.map : null; m.normalMap = t ? t.normalMap : null; m.roughnessMap = t ? t.orm : null; m.aoMap = t ? t.orm : null; m.needsUpdate = true; return m;
  }
  // what marks a variant: only its palest corners give light
  const GLOW = '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= smoothstep( 0.4, 0.9, max( vColor.r, max( vColor.g, vColor.b ) ) );';
  function glowMat(o) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.3 }, o));
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', GLOW); }; m.customProgramCacheKey = () => 'fbGlow'; m.userData.glow = true; return m;
  }
  // What it is hit by: balls laid along its parts so that a shot tells where one sees it, a hand's breadth at most out of the body or short of it
  // (tmp/foebody/b/fit.js, hits.js). L: x, y, z in the joint, the radius, whether it is the beast's middle; s: -1 the other side's. Twelve at most to a body. (With these the ball in the middle is left out: noCore)
  const balls = (n, part, L, s) => L.map((q) => ({ n, r: q[3], part, o: v3(q[0] * (s || 1), q[1], q[2]), mid: q[4] }));
  // The eyes: near by, and by day, dark and wet with a light deep in them; in the dark they throw back what light there is, as a beast's do,
  // and are what gives one away at a distance: the darker the place and the farther off, the wider their light opens, up to the whole ball
  // and a little over (far: how much, m; wide: how much of the ball is left out). A sight that brings the beast near shows its eye as it is near by
  let duskAt = -1, dusk = 0;
  const lumi = (l) => (l ? (l.color.r * 0.2126 + l.color.g * 0.7152 + l.color.b * 0.0722) * l.intensity : 0);
  const darkness = () => { const t = performance.now(); if (t - duskAt > 100) { duskAt = t; const L = G.game && G.game.lights; dusk = L ? 1 - 0.85 * ss(0.45, 0.9, lumi(L.hemi) + lumi(L.amb)) : 1; } return dusk; };
  function eyeMat(o) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, o)), u = (m.userData.shine = { value: new THREE.Vector4(0, 0, 2.6 / m.emissiveIntensity, 0.1) }); const f = (m.userData.fore = { value: 0 }); m.userData.far = m.userData.out = 0;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uShine = u; sh.uniforms.uFore = f;
      sh.vertexShader = 'uniform vec4 uShine;\nuniform float uFore;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * uShine.x;').replace('#include <project_vertex>', '#include <project_vertex>\n  { vec4 fe = projectionMatrix * vec4( mvPosition.xy, mvPosition.z + uFore, 1.0 ); gl_Position.z = fe.z / fe.w * gl_Position.w; }');
      sh.fragmentShader = 'uniform vec4 uShine;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float ev = max( vColor.r, max( vColor.g, vColor.b ) ); totalEmissiveRadiance *= mix( smoothstep( 0.4, 0.9, ev ), uShine.z * smoothstep( uShine.w * 0.3, uShine.w, ev ), uShine.y ); }');
    };
    m.customProgramCacheKey = () => 'fbEye'; return m;
  }
  function shine(r, sc, cam, g, m) {
    const u = m.userData.shine; if (!u) return; const e = this.matrixWorld.elements, c = cam.matrixWorld.elements, d = hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14]) * 1.303 / cam.projectionMatrix.elements[5], k = darkness() * ss(2.2, 7, d);
    u.value.x = m.userData.far * k; u.value.y = k; m.userData.fore.value = m.userData.out * k;
  }
  // (far, wide: how the light opens in the dark; fore: how far before the head it shows, m, so that a brow or a horn does not put it out)
  const eyes = (at, g, M, far, wide, fore) => { const o = put(at, g, M.eye, false); M.eye.userData.far = far; M.eye.userData.out = fore; M.eye.userData.shine.value.w = wide; o.onBeforeRender = shine; return o; };
  // a hide's edge catches what light there is (down of fine hair, the turn of a shell): more of it given back the more it is seen from its side. No light of its own
  function rimmed(m, k) {
    const was = m.onBeforeCompile, key = m.customProgramCacheKey, u = (m.userData.rim = { value: k });
    m.onBeforeCompile = function (sh, r) { if (was) was.call(this, sh, r); sh.uniforms.uRim = u; sh.fragmentShader = 'uniform float uRim;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  { float rm = 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ); diffuseColor.rgb *= 1.0 + uRim * rm * rm; }'); };
    m.customProgramCacheKey = function () { return 'fbRim' + (key ? key.call(this) : ''); };
  }
  // an eyeball looking along d: dark and wet, a light deep in its middle (lit: how much of it)
  function eyeball(c, p, d, r, lit, o) {
    o = o || {}; const s = nrm(crs(abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d)), w = crs(d, s), first = c.count, n = o.n || 9, m = o.m || 5, sq = o.sq || [1, 1];
    for (let i = 0; i <= m; i++) { const e = i / m * PI * (o.deep || 0.56); for (let j = 0; j <= n; j++) { const a = j / n * TAU, x = sin(e) * cos(a) * sq[0], y = sin(e) * sin(a) * sq[1], z = cos(e), k = i === 0 ? 1 : c01(1.15 - (e / (PI * 0.5)) / max(0.05, lit)), q = [0, 1, 2].map((h) => s[h] * x + w[h] * y + d[h] * z), v = max(0.1, k); c.vert(p[0] + q[0] * r, p[1] + q[1] * r, p[2] + q[2] * r, q[0], q[1], q[2], v, v, v, 0, 0); } }
    c.skin(first, m + 1, n + 1);
  }
  const put = (at, g, m, shade) => { const o = new THREE.Mesh(g, m); o.castShadow = shade !== false; if (shade === false) o.userData.noShade = true; at.add(o); return o; };
  const joint = X.joint;
  const GEO = {}, gk = (k, f) => GEO[k] || (GEO[k] = f());
  // the two stuffs a body wears: its hide (the variant's colour over the corners') and what is hard and glossy on it (its own colours)
  function dress(M, hide, o) {
    const c = M.skin.color.clone(), own = DEF && DEF.color; coat(M.skin, hide, o.skin);
    // (a variant's colour, dulled: a tinge over the beast's own markings, not a coat of paint)
    if (own) { const g = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; c.lerp(new THREE.Color(g, g, g), 0.4); }
    c.multiplyScalar((o.lum || 1) * (own ? 0.78 : 1));
    // (the darker a hide, the more it is raised, so that it is found in the dark; a pale one stays as it is)
    const L = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; M.skin.color.copy(c.multiplyScalar(1 + ((o.lift || 1) - 1) * c01(Math.log(0.3 / Math.max(1e-4, L)) / Math.log(5))));
    rimmed(M.skin, o.rim === undefined ? 1.2 : o.rim); coat(M.sec, null, Object.assign({ roughness: 0.3 }, o.sec)); M.sec.color.set(0xffffff);
    const e = eyeMat({ color: 0x2a2a2a, emissive: M.eye.emissive.clone(), emissiveIntensity: o.eye || 1.5, roughness: 0.12 }), i = M.all.indexOf(M.eye); M.eye.dispose(); M.eye = e; M.all[i] = e;
    return M;
  }
  const PLAN = {}; let DEF = null, RAW = false; // (whose body is being made; RAW: asked for its stuffs only, the start's samples for the shaders: one small face in each of them, nothing carved)
  const FACE = () => gk('face', () => { const c = new Clay(); c.vert(0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 0); c.vert(0.01, 0, 0, 0, 1, 0, 1, 1, 1, 1, 0); c.vert(0, 0, 0.01, 0, 1, 0, 1, 1, 1, 0, 1); c.tri(0, 2, 1); return c.geo(); });
  const shapes = (fn) => (RAW ? new Proxy({}, { get: () => FACE() }) : fn());

  // ================================================================ 大コウモリ
  // The skin of its wings is one sheet each, worked out anew from where its bones are at that moment (the shoulder's, the hand's and the
  // flank's joints: whatever moves those, the sheet stays drawn between them). A corner of it lies between two ribs - the long fingers, the
  // edge of the forearm, the flank - and bellies out by how hard the air is pressed
  const WR = { // the ribs, of the right wing: [whose frame, places from the root to the edge]  (0 the hand, 1 the arm, 2 the body)
    f2: [0, [[0, 0, 0], [0.17, 0.004, 0.034], [0.335, -0.004, 0.012], [0.485, -0.022, -0.115]]], f3: [0, [[0, 0, 0], [0.18, 0.002, -0.03], [0.35, -0.012, -0.08], [0.485, -0.022, -0.115]]],
    f4: [0, [[0, 0, 0], [0.125, 0.006, -0.125], [0.205, -0.004, -0.255], [0.245, -0.03, -0.375]]], f5: [0, [[0, 0, 0], [0.01, 0.008, -0.16], [0.005, -0.002, -0.29], [-0.03, -0.03, -0.41]]],
    a1: [1, [[0.33, -0.004, -0.05], [0.315, 0.0, -0.17], [0.285, -0.012, -0.28], [0.25, -0.03, -0.35]]], a2: [1, [[0.17, -0.012, -0.115], [0.16, -0.008, -0.2], [0.145, -0.014, -0.275], [0.13, -0.026, -0.335]]],
    b: [2, [[0.13, 0.045, 0.0], [0.135, 0.0, -0.12], [0.1, -0.02, -0.24], [0.07, -0.035, -0.35]]],
  };
  const RIBS = ['f2', 'f3', 'f4', 'f5', 'a1', 'a2', 'b'], SCAL = [0.04, 0.3, 0.27, 0.24, 0.2, 0.2], GAPN = [2, 7, 7, 6, 5, 6], WROW = 8;
  // the sheet's corners once and for all: of which four points each is made and by how much, how it bellies, its colour; the edge is torn
  const wingPlan = (side) => gk('batwing' + side, () => {
    const pts = [], at = {}; for (const k of RIBS) { at[k] = pts.length; for (const p of WR[k][1]) pts.push([WR[k][0], p[0] * side, p[1], p[2]]); }
    const cols = []; RIBS.slice(0, 6).forEach((k, g) => { for (let j = 0; j < GAPN[g]; j++) cols.push([g, j / GAPN[g]]); }); cols.push([5, 1]);
    const n = cols.length, W = [], B = [], uv = [], col = [], idx = [], R = dice(side > 0 ? 71 : 113), tear = {}; // (torn: how far in, by the column)
    for (const [g, j, d] of side > 0 ? [[1, 3, 0.46], [2, 5, 0.3], [3, 2, 0.4], [4, 3, 0.22], [5, 3, 0.36]] : [[1, 4, 0.3], [2, 2, 0.5], [3, 4, 0.26], [4, 2, 0.34], [5, 2, 0.24]]) tear[GAPN.slice(0, g).reduce((a, b) => a + b, 0) + j] = d;
    cols.forEach(([g, u], c) => {
      const A0 = at[RIBS[g]], B0 = at[RIBS[g + 1]], u4 = 4 * u * (1 - u), end = 1 - SCAL[g] * pow(u4, 0.7) - (tear[c] || 0) - (u4 > 0 ? 0.05 * R() : 0), wid = [0.05, 0.3, 0.3, 0.26, 0.15, 0.16][g];
      for (let r = 0; r <= WROW; r++) {
        const t = r / WROW * end, s = min(2.9999, t * 3), i = floor(s), f = s - i, ax = lerp(c / (n - 1), c / (n - 1), 0);
        W.push([A0 + i, (1 - u) * (1 - f), A0 + i + 1, (1 - u) * f, B0 + i, u * (1 - f), B0 + i + 1, u * f]); B.push(u4 * wid * sin(PI * min(1, 0.12 + t * 0.62)) * (g ? 1 : 0.2));
        uv.push(c / (n - 1) * 4, r / WROW * end * 2);
        const near = min(u, 1 - u) * GAPN[g], k = (0.78 + 0.3 * vn(c * 0.7, r * 0.8, 3) - 0.22 * ss(1, 0, near) - 0.3 * ss(0.8, 1, r / WROW)) * (1 - 0.35 * bump(vn(c * 0.45 + 9, r * 0.6, 1), 0.5, 0.05)); col.push(lin(k * 1.06), lin(k * 0.94), lin(k * 0.88));
      }
    });
    for (let c = 0; c < n - 1; c++) for (let r = 0; r < WROW; r++) { const a = c * (WROW + 1) + r, b = a + WROW + 1; if (side > 0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1); }
    // (before the arm: the fold from the shoulder to the hand)
    const f0 = W.length, P0 = pts.length, arm = [[0.02, 0.0, 0.01], [0.17, -0.012, -0.11], [0.45, 0, -0.004]], lead = [[0.02, 0.02, 0.055], [0.22, 0.012, 0.012], [0.46, 0.002, 0.012]]; for (const p of arm.concat(lead)) pts.push([1, p[0] * side, p[1], p[2]]);
    for (let c = 0; c <= 6; c++) for (let r = 0; r <= 2; r++) { const s = min(1.9999, c / 3), i = floor(s), f = s - i, u = r / 2; W.push([P0 + i, (1 - u) * (1 - f), P0 + i + 1, (1 - u) * f, P0 + 3 + i, u * (1 - f), P0 + 4 + i, u * f]); B.push(r === 1 ? 0.03 : 0); uv.push(c / 6 * 2, u * 0.5); const k = 0.72 + 0.2 * vn(c, r, 7); col.push(lin(k * 1.06), lin(k * 0.94), lin(k * 0.88)); }
    for (let c = 0; c < 6; c++) for (let r = 0; r < 2; r++) { const a = f0 + c * 3 + r, b = a + 3; if (side < 0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1); }
    return { pts, W: Float32Array.from(W.flat()), B: Float32Array.from(B), n: W.length, nc: n, uv: new THREE.BufferAttribute(new Float32Array(uv), 2), col: new THREE.BufferAttribute(new Float32Array(col), 3), idx: new THREE.BufferAttribute(new Uint16Array(idx), 1), f0 };
  });
  const MI = new THREE.Matrix4();
  class Wing extends THREE.Mesh {
    constructor(plan, mat, sh, tip) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(plan.n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(plan.n * 3), 3)); g.setAttribute('uv', plan.uv); g.setAttribute('color', plan.col); g.setIndex(plan.idx);
      g.boundingSphere = new THREE.Sphere(v3(0, 0, -0.1), 1.15); g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
      super(g, mat); this.plan = plan; this.sh = sh; this.tip = tip; this.sag = 0.1; this.Q = new Float32Array(plan.pts.length * 3); this.key = NaN; this.castShadow = true;
    }
    updateMatrixWorld(force) { this.draw(); super.updateMatrixWorld(force); }
    draw() {
      const { plan, sh, tip, Q } = this, a = sh.rotation, b = tip.rotation, key = a.x * 1.13 + a.y * 3.71 + a.z * 7.77 + b.x * 11.3 + b.y * 17.9 + b.z * 29.3 + this.sag * 41 + sh.position.x * 5 + sh.position.y * 3; if (key === this.key) return; this.key = key;
      tip.updateMatrix(); sh.updateMatrix(); const T = tip.matrix.elements, S = MI.copy(sh.matrix).invert().elements, pts = plan.pts;
      for (let i = 0; i < pts.length; i++) { const p = pts[i], m = p[0] === 0 ? T : p[0] === 2 ? S : null, x = p[1], y = p[2], z = p[3], j = i * 3; if (m) { Q[j] = m[0] * x + m[4] * y + m[8] * z + m[12]; Q[j + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; Q[j + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; } else { Q[j] = x; Q[j + 1] = y; Q[j + 2] = z; } }
      const P = this.geometry.attributes.position.array, N = this.geometry.attributes.normal.array, W = plan.W, B = plan.B, n = plan.n, sag = this.sag, ux = T[4] * 0.6, uy = 0.4 + T[5] * 0.6, uz = T[6] * 0.6;
      for (let i = 0, w = 0, j = 0; i < n; i++, w += 8, j += 3) { const a0 = W[w] * 3, a1 = W[w + 2] * 3, b0 = W[w + 4] * 3, b1 = W[w + 6] * 3, k0 = W[w + 1], k1 = W[w + 3], k2 = W[w + 5], k3 = W[w + 7], s = B[i] * sag; P[j] = Q[a0] * k0 + Q[a1] * k1 + Q[b0] * k2 + Q[b1] * k3 + ux * s; P[j + 1] = Q[a0 + 1] * k0 + Q[a1 + 1] * k1 + Q[b0 + 1] * k2 + Q[b1 + 1] * k3 + uy * s; P[j + 2] = Q[a0 + 2] * k0 + Q[a1 + 2] * k1 + Q[b0 + 2] * k2 + Q[b1 + 2] * k3 + uz * s; }
      const grid = (f, nc, nr, sg) => { for (let c = 0; c < nc; c++) for (let r = 0; r < nr; r++) { const i = f + c * nr + r, l = (c ? i - nr : i) * 3, h = (c < nc - 1 ? i + nr : i) * 3, u = (r ? i - 1 : i) * 3, d = (r < nr - 1 ? i + 1 : i) * 3, ax = P[h] - P[l], ay = P[h + 1] - P[l + 1], az = P[h + 2] - P[l + 2], bx = P[d] - P[u], by = P[d + 1] - P[u + 1], bz = P[d + 2] - P[u + 2]; let x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax; const q = sg / (sqrt(x * x + y * y + z * z) || 1); N[i * 3] = x * q; N[i * 3 + 1] = y * q; N[i * 3 + 2] = z * q; } };
      const sg = pts[3][1] > 0 ? 1 : -1; grid(0, plan.nc, WROW + 1, sg); grid(plan.f0, 7, 3, -sg);
      this.geometry.attributes.position.needsUpdate = true; this.geometry.attributes.normal.needsUpdate = true;
    }
  }
  if (G.GFX && G.GFX.EXSRC) G.GFX.EXSRC.fb_wing = [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 2.), n2 = fbm(uv, 34., 3.), w1 = ridge(uv, 7., 4.), w2 = ridge(uv + vec2(.13, .07), 17., 8.), cr = fbmA(uv, vec2(70., 9.), 6.);
  float ve = smoothstep(.72, .95, w1) , vs = smoothstep(.76, .96, w2) * .6, v = max(ve, vs);
  h = .5 + v * .3 + (cr - .5) * .35 + (n2 - .5) * .16;
  col = S(vec3(.92 + (n1 - .5) * .3 + (cr - .5) * .2) * mix(vec3(1.), vec3(.52, .38, .36), v));
  rough = .62 + (n2 - .5) * .3 - v * .12; metal = 0.;
}`];
  // (light that falls on the far side of the skin comes through it, reddened)
  const THROUGH = `#include <lights_fragment_end>
  { vec3 fbT = vec3( 0. );
  #if NUM_DIR_LIGHTS > 0
    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) fbT += directionalLights[ i ].color * max( 0., - dot( normal, directionalLights[ i ].direction ) );
  #endif
  #if NUM_POINT_LIGHTS > 0
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { vec3 fbL = pointLights[ i ].position + vViewPosition; float fbD = length( fbL ); fbT += pointLights[ i ].color * max( 0., - dot( normal, fbL / fbD ) ) * getDistanceAttenuation( fbD, pointLights[ i ].distance, pointLights[ i ].decay ); }
  #endif
  reflectedLight.directDiffuse += fbT * diffuseColor.rgb * vec3( .62, .22, .12 ) * RECIPROCAL_PI; }`;
  function wingMat(M, lum) {
    const m = coat(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), 'fb_wing', { roughness: 1 }); m.color.copy(M.skin.color).multiplyScalar(lum);
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', THROUGH); }; m.customProgramCacheKey = () => 'fbWing'; m.userData.thin = true; M.wing = m; M.all.push(m); return m;
  }
  const BFUR0 = [0.4, 0.36, 0.33], BFUR1 = [1.02, 0.9, 0.8];
  const batGeo = () => gk('bat', () => {
    const S = SS(), sn = S.smin, sx = S.smax, G0 = {}, bare = (c, k) => { c[0] = 1.15 * k; c[1] = 0.86 * k; c[2] = 0.78 * k; };
    // ---- the trunk: a deep chest and the shoulders over it, narrow at the hip; all of it furred, a thick collar of it at the neck
    { const c = new Clay();
      const f = (x, y, z) => { const ax = abs(x); let d = S.ell(x, y, z, 0, 0.0, 0.055, 0.135, 0.15, 0.185); d = sn(d, S.ell(x, y, z, 0, -0.015, -0.15, 0.092, 0.095, 0.15), 0.07); d = sn(d, S.ell(ax, y, z, 0.115, 0.055, 0.03, 0.065, 0.06, 0.085), 0.05); d = sn(d, S.cap(ax, y, z, 0.05, -0.04, -0.2, 0.075, -0.045, -0.27, 0.035), 0.03); d = sn(d, S.ell(x, y, z, 0, 0.075, 0.19, 0.1, 0.095, 0.1), 0.06);
        return d + 0.012 * (vn(x * 16, y * 16, z * 9) - 0.5) + 0.006 * (vn(x * 38, y * 38, z * 22) - 0.5); };
      const i0 = c.sweep(f, [[0, 0.07, 0.2], [0, 0.0, 0.03], [0, -0.02, -0.2]], { nu: 13, nv: 20, c0: 3, c1: 4, girth: 0.8, ao: 0.05, col: (o, x, y, z, nx, ny) => { const n = fbm(x * 18, y * 18, z * 9), k = 0.72 + 0.6 * (n - 0.5) - 0.12 * max(0, -ny), g = ss(0.02, 0.2, z) * 0.2; o[0] = k * (1.02 + g); o[1] = k * (0.98 + g * 0.6); o[2] = k * (0.94 + g * 0.3); } });
      c.hair(i0, 0, 900, 15, (p, n, R) => { const col = ss(0.02, 0.2, p[2]), l = 0.045 + 0.035 * R() + 0.04 * col * R(), k = 0.75 + 0.5 * R(); return [[n[0] * 0.42 + (R() - 0.5) * 0.3, n[1] * 0.42 - 0.12 + (R() - 0.5) * 0.2, n[2] * 0.4 - 1 + col * 0.2], l, 0.0046, BFUR0, BFUR1.map((v) => v * k)]; });
      G0.body = c.geo(); }
    // ---- the head: a short pushed-in face, naked about the mouth, a leaf of skin standing on the nose, the jaw hanging open
    const lip = (x, y, z) => { let d = S.ell(x, y, z, 0, -0.022, 0.078, 0.052, 0.036, 0.052); return d; };
    const skull = (x, y, z) => { const ax = abs(x);
      let d = S.ell(x, y, z, 0, 0.012, -0.005, 0.084, 0.079, 0.098); d = sn(d, lip(x, y, z), 0.028); d = sn(d, S.ell(ax, y, z, 0.043, 0.047, 0.052, 0.032, 0.017, 0.028), 0.018); d = sn(d, S.ell(ax, y, z, 0.034, -0.018, 0.098, 0.028, 0.024, 0.026), 0.014);
      d = S.cut(d, S.sph(ax, y, z, 0.05, 0.022, 0.083, 0.0145), 0.014); d = S.cut(d, S.ell(x, y, z, 0, -0.062, 0.1, 0.034, 0.028, 0.055), 0.014); d = S.cut(d, S.sph(ax, y, z, 0.011, 0.002, 0.128, 0.007), 0.006);
      return d + 0.0035 * sin(z * 260 + y * 120) * ss(0.075, 0.1, z) * ss(0.03, -0.01, y) + 0.004 * (vn(x * 40, y * 40, z * 40) - 0.5); };
    { const c = new Clay();
      const i0 = c.sweep(skull, [[0, 0.015, -0.05], [0, 0.01, 0.02], [0, -0.012, 0.08]], { nu: 9, nv: 26, c0: 4, c1: 7, girth: 0.5, ao: 0.022, aoK: 0.85, col: (o, x, y, z, nx, ny) => { const n = fbm(x * 26, y * 26, z * 26), b = ss(0.045, 0.085, z), k = 0.74 + 0.5 * (n - 0.5); o[0] = lerp(k, 0.86 * (0.62 + 0.76 * n), b); o[1] = lerp(k * 0.96, 0.68 * (0.62 + 0.76 * n), b); o[2] = lerp(k * 0.92, 0.62 * (0.62 + 0.76 * n), b); if (y < -0.035 && z > 0.06 && abs(x) < 0.04) { const m = ss(-0.03, -0.045, y); o[0] = lerp(o[0], 0.75, m); o[1] = lerp(o[1], 0.2, m); o[2] = lerp(o[2], 0.2, m); } } });
      c.hair(i0, 0, 300, 25, (p, n, R) => (p[2] > 0.06 || (abs(p[0]) > 0.03 && p[1] > 0.03 && p[2] > 0.035) ? null : [[n[0] * 0.5 + (R() - 0.5) * 0.3, n[1] * 0.5, n[2] * 0.4 - 0.95], 0.028 + 0.035 * R(), 0.0038, BFUR0, BFUR1]));
      // the lower jaw, dropped
      const i1 = c.sweep((x, y, z) => { let d = S.ell(x, y, z, 0, -0.083, 0.052, 0.042, 0.02, 0.058); d = S.cut(d, S.ell(x, y, z, 0, -0.063, 0.07, 0.029, 0.018, 0.04), 0.008); return sn(d, S.cap(abs(x), y, z, 0.035, -0.078, 0.02, 0.05, -0.03, -0.012, 0.016), 0.018); }, [[0, -0.085, 0.015], [0, -0.092, 0.092]], { nu: 7, nv: 16, c0: 3, c1: 3, girth: 0.25, ao: 0.012, col: (o, x, y, z, nx, ny) => { const m = ny > 0.3 && abs(x) < 0.034 ? 1 : 0, n = 0.8 + 0.4 * (vn(x * 50, y * 50, z * 50) - 0.5); o[0] = (m ? 0.8 : 1.02) * n; o[1] = (m ? 0.22 : 0.76) * n; o[2] = (m ? 0.22 : 0.68) * n; } });
      c.hair(i1, 0, 34, 27, (p, n, R) => (n[1] > -0.2 ? null : [[n[0] * 0.6, -0.5, -0.5 + (R() - 0.5) * 0.4], 0.02 + 0.025 * R(), 0.0036, BFUR0, BFUR1]));
      c.spike([0, -0.077, 0.04], nrm([0, 0.12, 1]), 0.075, 0.017, { sides: 6, segs: 4, flat: 0.45, bend: [0, -0.02, 0], c0: [0.6, 0.17, 0.18], c1: [0.95, 0.35, 0.33], rad: (u) => 1 - 0.4 * u * u });
      // the leaf
      c.sheet((u, w) => { const x = (w - 0.5) * 2, h = u, wd = 0.03 * sin(PI * (0.12 + 0.88 * h) * 0.97) * (1.05 - 0.25 * h); return [x * wd, 0.008 + 0.082 * h, 0.121 - 0.022 * h - 0.014 * x * x + 0.012 * bump(x, 0, 0.22)]; }, 7, 8, { two: true, th: 0.004, col: (o, u, w) => { const k = 0.9 + 0.3 * bump(w, 0.5, 0.1) - 0.3 * bump(abs(w - 0.5), 0.26, 0.07); o[0] = 0.84 * k; o[1] = 0.64 * k; o[2] = 0.58 * k; } });
      // the ears: great cups, ribbed across, their edge nicked
      for (const s of [-1, 1]) { const m = mat([s * 0.05, 0.055, -0.03], [-0.22, s * 0.5, -s * 0.42]); c.at(m);
        c.sheet((u, w) => { const a = (w - 0.5) * 3.7 * (1 - 0.45 * u), wd = 0.05 * (0.62 + 1.05 * sin(PI * pow(u, 0.72) * 0.86)) * (1 - 0.94 * pow(u, 4)), nick = (abs(w - 0.1) < 0.08 && u > 0.5 && u < 0.62) ? 0.86 : 1; return [sin(a) * wd * nick, 0.215 * u - 0.012 * cos(a), -cos(a) * wd * 0.72 + 0.02 - 0.05 * u * u]; }, 9, 8, { two: true, th: 0.006, col: (o, u, w, x, y, z, side) => { const k = 0.8 + 0.2 * sin(u * 62) * ss(0.12, 0.3, u) - 0.25 * u + 0.12 * vn(u * 9, w * 9, s + 4), inn = side < 0 ? 1 : 0; o[0] = k * (inn ? 0.92 : 0.78); o[1] = k * (inn ? 0.64 : 0.7); o[2] = k * (inn ? 0.58 : 0.66); } });
        c.sheet((u, w) => [(w - 0.5) * 0.02 * (1 - u * 0.9), 0.01 + 0.075 * u, 0.018 + 0.01 * u], 3, 2, { two: true, th: 0.004, col: (o) => { o[0] = 0.8; o[1] = 0.58; o[2] = 0.52; } }); c.at(); }
      G0.head = c.geo(); }
    { const c = new Clay(); for (const s of [-1, 1]) eyeball(c, [s * 0.0475, 0.0215, 0.0735], nrm([s * 0.5, 0.12, 1]), 0.0125, 0.6, { n: 9, m: 4 }); G0.eyes = c.geo(); }
    // ---- teeth and claws, the hard dark things
    { const c = new Clay(), iv = [[0.62, 0.55, 0.4], [0.95, 0.9, 0.78]], T = (p, d, l, r, b) => c.spike(p, nrm(d), l, r, { sides: 5, segs: 3, c0: iv[0], c1: iv[1], bend: b, pow: 0.6 });
      for (const s of [-1, 1]) { T([s * 0.023, -0.034, 0.113], [s * 0.05, -1, 0.12], 0.044, 0.0075, [0, 0, -0.012]); T([s * 0.0085, -0.036, 0.122], [0, -1, 0.15], 0.018, 0.005); T([s * 0.033, -0.036, 0.09], [s * 0.1, -1, 0], 0.017, 0.006); T([s * 0.036, -0.036, 0.072], [s * 0.1, -1, 0], 0.014, 0.006); T([s * 0.019, -0.078, 0.1], [s * 0.08, 1, 0.2], 0.031, 0.006, [0, 0, -0.006]); T([s * 0.007, -0.077, 0.106], [0, 1, 0.2], 0.013, 0.004); T([s * 0.029, -0.078, 0.076], [s * 0.1, 1, 0], 0.013, 0.005); }
      G0.teeth = c.geo(); }
    // ---- the wing's arm and hand, lean, the skin tight on the bone; the thumb with its hook
    const bone = (c, P, r0, r1, nu, sw) => c.tube(P, (u) => lerp(r0, r1, u) * (1 + (sw || 0) * (bump(u, 0, 0.1) + bump(u, 1, 0.1))), { nu, nv: 6, col: (o, u, a, x, y, z) => { const k = 0.7 + 0.35 * cos(a) * 0.4 + 0.3 * (vn(x * 40, y * 40, z * 40) - 0.5) + 0.2 * (bump(u, 0, 0.08) + bump(u, 1, 0.08)); o[0] = k * 1.1; o[1] = k * 0.9; o[2] = k * 0.82; } });
    for (const s of [-1, 1]) {
      const c = new Clay(), mx = (P) => P.map((p) => [p[0] * s, p[1], p[2]]);
      const i0 = c.tube(mx([[-0.03, 0.0, 0.01], [0.08, 0.0, -0.045], [0.17, -0.01, -0.112]]), (u) => 0.044 - 0.022 * u + 0.006 * bump(u, 1, 0.12), { nu: 6, nv: 8, col: (o, u, a, x, y, z) => { const k = 0.72 + 0.4 * (vn(x * 30, y * 30, z * 30) - 0.5); o[0] = k * 1.05; o[1] = k * 0.95; o[2] = k * 0.9; } });
      c.tube(mx([[0.17, -0.01, -0.112], [0.25, 0.004, -0.07], [0.35, 0.004, -0.035], [0.462, 0, 0.0]]), (u) => 0.0215 + 0.009 * bump(u, 0.24, 0.18) - 0.0085 * u + 0.006 * bump(u, 1, 0.06), { nu: 8, nv: 7, col: (o, u, a, x, y, z) => { const k = 0.74 + 0.4 * (vn(x * 30, y * 30, z * 30) - 0.5) + 0.12 * cos(a); o[0] = k * 1.08; o[1] = k * 0.9; o[2] = k * 0.82; } });
      c.hair(i0, 0, 110, 35, (p, n, R) => (abs(p[0]) > 0.26 ? null : [[n[0] * 0.5, n[1] * 0.7, -0.8], 0.03 + 0.03 * R(), 0.004, BFUR0, BFUR1])); G0['arm' + s] = c.geo();
      const h = new Clay(), F = (k, r0, r1) => bone(h, mx(WR[k][1]), r0, r1, 7, 0.35); F('f2', 0.0105, 0.004); F('f3', 0.0115, 0.0035); F('f4', 0.0115, 0.0035); F('f5', 0.012, 0.004); for (const k of ['f2', 'f3', 'f4', 'f5']) for (const p of WR[k][1].slice(1, 3)) dome(h, add3([p[0] * s, p[1], p[2]], [0, 1, 0], -0.002), [0, 1, 0], 0.0105, 0.0125, [[0.7, 0.58, 0.52], [0.9, 0.74, 0.66], [1, 0.84, 0.76]], false, 5);
      bone(h, mx([[-0.01, 0, 0.0], [0.008, 0.012, 0.045], [0.016, 0.02, 0.07]]), 0.0125, 0.0085, 3, 0.2); h.spike([0.016 * s, 0.021, 0.066], nrm([0.12 * s, 0.35, 1]), 0.052, 0.0095, { sides: 5, segs: 4, bend: [0, -0.045, -0.006], c0: [0.4, 0.34, 0.28], c1: [0.12, 0.1, 0.09] }); G0['hand' + s] = h.geo();
    }
    // ---- a leg: a bony thigh and shin, five long hooked toes
    { const c = new Clay(), i0 = c.tube([[0, 0.02, 0.02], [0, -0.03, -0.02], [0, -0.085, -0.03]], (u) => 0.029 - 0.014 * u, { nu: 5, nv: 7, col: (o, u, a, x, y, z) => { const k = 0.66 + 0.3 * vn(x * 40, y * 40, z * 40); o[0] = k * 1.05; o[1] = k * 0.95; o[2] = k * 0.9; } }); c.hair(i0, 0, 46, 45, (p, n, R) => [[n[0] * 0.6, -0.4, n[2] * 0.5 - 0.6], 0.025 + 0.02 * R(), 0.004, BFUR0, BFUR1]); G0.thigh = c.geo();
      const d = new Clay(); bone(d, [[0, 0, 0], [0, -0.05, 0.004], [0, -0.1, -0.004]], 0.0135, 0.0085, 4, 0.2); bone(d, [[0, -0.098, -0.006], [0, -0.112, 0.022]], 0.0135, 0.012, 2, 0);
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.24, w = [sin(a), -0.28, cos(a)]; bone(d, [[sin(a) * 0.008, -0.11, 0.018], [sin(a) * 0.035, -0.117, 0.018 + 0.032 * cos(a)]], 0.0062, 0.005, 2, 0); d.spike([sin(a) * 0.034, -0.116, 0.017 + 0.031 * cos(a)], nrm(w), 0.034, 0.0062, { sides: 4, segs: 3, bend: [0, -0.024, -0.004], c0: [0.36, 0.3, 0.25], c1: [0.1, 0.085, 0.08] }); } G0.shin = d.geo(); }
    return G0;
  });
  PLAN.bat = function (root, M, def) {
    const g = shapes(batGeo); dress(M, 'fur', { lum: 2.15, lift: 1.7, rim: 2, skin: { roughness: 0.62 }, sec: { roughness: 0.34 }, eye: 1.7 }); const mem = wingMat(M, 1.15);
    const body = joint(root, 0, 0, 0); put(body, g.body, M.skin);
    const head = joint(body, 0, 0.12, 0.26); put(head, g.head, M.skin); eyes(head, g.eyes, M, 0.026, 0.1, 0.09); put(head, g.teeth, M.sec, false);
    const wings = [], own = [], sheets = [];
    for (const s of [-1, 1]) {
      const sh = joint(body, s * 0.15, 0.06, 0), tip = joint(sh, s * 0.46, 0, 0); put(sh, g['arm' + s], M.skin); put(tip, g['hand' + s], M.skin);
      if (RAW) { put(sh, FACE(), mem); wings.push({ sh, tip, s }); continue; } const w = new Wing(wingPlan(s), mem, sh, tip); sh.add(w); sheets.push(w); own.push(w.geometry); wings.push({ sh, tip, s });
    }
    const legs = []; for (const s of [-1, 1]) { const hip = joint(body, s * 0.065, -0.045, -0.255), kn = joint(hip, 0, -0.085, -0.03); hip.rotation.x = 0.95; kn.rotation.x = 0.35; put(hip, g.thigh, M.skin); put(kn, g.shin, M.skin); legs.push({ hip, kn, s }); }
    mark(root, M, def.variant, 'bat', {
      body: [g.body, null, (p, n) => ss(0.0, 0.6, n[1])], head: [g.head, (p) => ss(0.17, 0.27, p[1]) * 0.9, (p, n) => ss(0.2, 0.7, n[1]) * 0.5], armL: [g['arm-1'], (p) => ss(0.2, 0.46, abs(p[0])) * 0.6, null], armR: [g.arm1, (p) => ss(0.2, 0.46, abs(p[0])) * 0.6, null], handL: [g['hand-1'], (p) => ss(0.12, 0.4, hypot(p[0], p[2])), null], handR: [g.hand1, (p) => ss(0.12, 0.4, hypot(p[0], p[2])), null], shin: [g.shin, (p) => ss(-0.05, -0.11, p[1]), null],
    }, {
      body: [body, { g: g.body, k: 0.62, n: 0.9, w: (p, n) => ss(0.3, 0.7, n[1]) * ss(0.24, 0.16, p[2]), line: [[0.01, 0.13, 0.16], [0, 0.07, -0.22]], rib: 0.2, ribs: 5 }],
      head: [head, { g: g.head, k: 0.4, n: 0.35, w: (p, n) => ss(0.5, 0.85, n[1]) * ss(0.05, 0.02, p[2]), line: [[0.005, 0.085, 0.04], [0, 0.075, -0.06]], rib: 0.07, ribs: 2, horns: [-1, 1].map((s) => [[s * 0.028, 0.078, 0.012], [s * 0.3, 0.85, 0.1], 0.15, 0.0165, [s * 0.02, 0.0, -0.1]]) }],
    });
    let last = 0;
    return {
      J: { body, head, wings }, h: 0.8, r: 0.45, fly: true, noCore: true, own, legs, sheets,
      hits: [{ n: head, r: 0.14, part: 'head', o: V(0, 0.02, -0.03) }].concat(balls(body, 'body', [[0, -0.02, -0.04, 0.2]]),
        ...wings.map((q) => (q.b = balls(q.sh, 'body', [[0.12, 0, -0.17, 0.1], [0.32, 0, -0.18, 0.11], [0.53, 0, -0.2, 0.08]], q.s)).concat(balls(q.tip, 'body', [[0.05, 0, -0.16, 0.1], [0.27, 0, -0.14, 0.085]], q.s)))),
      orn: { head, back: body, backZ: [0, 0], backY: 0.18 },
      animate(a) {
        const w = a.atk > 0 ? 10 : 16, f = sin(a.t * w), c = cos(a.t * w), up = max(0, c);
        for (const q of wings) {
          q.sh.rotation.z = q.s * (f * 0.8 - 0.1) * (1 - a.atk * 0.7); q.tip.rotation.z = q.s * f * 0.5;
          // (drawn up half shut, the hand folding back; thrown down open)
          q.tip.rotation.y = q.s * (0.12 + 0.62 * up * (1 - a.atk * 0.8)); q.sh.rotation.y = q.s * (0.05 + 0.16 * up - 0.12 * a.atk); q.sh.rotation.x = -0.16 * c * (1 - a.atk * 0.6);
        }
        const sag = (0.26 - 0.62 * c) * (1 - a.atk * 0.45) + 0.12 * a.atk; for (const q of sheets) q.sag = sag;
        for (const q of wings) { q.b[0].o.y = 0.03 * sag; q.b[1].o.y = 0.1 * sag; q.b[2].o.y = 0.2 * sag; } // (what is hit fills and slackens with the skin)
        body.rotation.x = 0.3 + a.atk * 0.6 - a.flinch * 0.5; body.position.y = sin(a.t * w + 2.6) * 0.04;
        head.rotation.x = -0.24 - a.atk * 0.35 + 0.05 * sin(a.t * 3.1);
        for (const l of legs) { l.hip.rotation.x = 0.95 + 0.12 * sin(a.t * w + 1 + l.s) - 1.15 * a.atk - 0.35 * a.wind; l.kn.rotation.x = 0.35 + 0.08 * f + 0.35 * a.wind; l.hip.rotation.z = l.s * (0.08 + 0.2 * a.atk); }
        last = a.t;
      },
    };
  };

  // ================================================================ 洞窟蜘蛛
  // the hair of it: brown-black at the root, rusty at the tip
  const SPH0 = [0.5, 0.46, 0.42], SPH1 = [1.25, 1.0, 0.8];
  // a leg's two parts lie along +x from their joints; the shin is drawn out to where the floor is (its foot at 0.83 out, 0 up, as it stands)
  const SHIN = [[0, 0, 0], [0.2, 0.012, 0], [0.38, 0, 0], [0.6, -0.028, 0], [0.75, -0.062, 0], [0.885, -0.112, 0]];
  const spiderGeo = () => gk('spider', () => {
    const S = SS(), sn = S.smin, sx = S.smax, G0 = {};
    // ---- the fore-body's shield: a low dome with furrows running out from its middle, the face raised before it, a hump under the eyes
    const shield = (x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.0, -0.1, 0.185, 0.098, 0.225);
      const r = hypot(x, z + 0.11), th = atan2(abs(x), z + 0.11);
      d += 0.0105 * ss(0.03, 0.09, r) * pow(max(0, cos(th * 5.1 - 0.35)), 7) * ss(-0.03, 0.03, y) + 0.016 * Math.exp(-(x * x * 900 + (z + 0.11) * (z + 0.11) * 260)) * (y > 0 ? 1 : 0);
      d = sn(d, S.ell(x, y, z, 0, 0.045, 0.08, 0.118, 0.088, 0.14), 0.035);
      d = sn(d, S.ell(x, y, z, 0, 0.1, 0.155, 0.066, 0.045, 0.055), 0.03);
      for (const s of [-1, 1]) d = sn(d, S.ell(x, y, z, s * 0.062, -0.022, 0.165, 0.058, 0.05, 0.05), 0.025);
      return sx(d, -(y + 0.05), 0.03) + 0.0035 * (vn(x * 26, y * 26, z * 26) - 0.5);
    };
    { const c = new Clay();
      const i0 = c.sweep(shield, [[0, 0.005, -0.25], [0, 0.02, -0.1], [0, 0.035, 0.08], [0, 0.03, 0.14]], { nu: 10, nv: 22, c0: 3, c1: 4, girth: 0.85, ao: 0.04, col: (o, x, y, z, nx, ny, nz, sh, u, a) => {
        const n = fbm(x * 14, y * 14, z * 14), th = atan2(abs(x), z + 0.11), r = hypot(x, z + 0.11), rad = ss(0.04, 0.1, r) * pow(max(0, cos(th * 5.1 - 0.35)), 5), edge = ss(0.02, -0.03, y);
        let k = 0.95 + 0.35 * (n - 0.5) - 0.34 * rad - 0.2 * edge; const pale = bump(x, 0, 0.022) * ss(0.16, -0.02, z) * 0.35 + 0.3 * (1 - rad) * ss(0.13, 0.17, r) * ss(0.23, 0.18, r);
        o[0] = k * (1 + 1.0 * pale); o[1] = k * (1 + 0.8 * pale); o[2] = k * (1 + 0.55 * pale); if (z > 0.17 && ny < 0.7) { o[0] *= 0.7; o[1] *= 0.66; o[2] *= 0.64; }
      } });
      c.hair(i0, 0, 140, 11, (p, n, R) => (p[1] < -0.02 ? null : [[n[0] * 0.7 + (R() - 0.5) * 0.4, n[1] * 0.5 + 0.1, n[2] * 0.4 + (p[2] > 0.1 ? 0.5 : -0.7)], 0.03 + 0.03 * R(), 0.0022, SPH0, SPH1]));
      // the lashes over the jaws
      for (let i = 0; i < 16; i++) { const R = dice(300 + i), x = (R() - 0.5) * 0.2; c.spike([x, -0.02 + 0.05 * R(), 0.2], nrm([x * 1.5, -0.25 + 0.4 * R(), 1]), 0.05 + 0.03 * R(), 0.0028, { c0: SPH0, c1: SPH1, bend: [0, -0.02, 0], segs: 2 }); }
      // two feelers, jointed, held low before it
      for (const s of [-1, 1]) {
        const P = [[s * 0.06, -0.045, 0.1], [s * 0.165, 0.0, 0.19], [s * 0.205, 0.005, 0.3], [s * 0.185, -0.07, 0.37], [s * 0.165, -0.15, 0.4]], f0 = c.i.length;
        c.tube(P, (u) => 0.0165 * (1 - 0.8 * ss(0.9, 1, u)) * (1 + 0.45 * bump(u, 0.2, 0.12) - 0.22 * bump(u, 0.47, 0.05) + 0.25 * bump(u, 0.6, 0.1) - 0.2 * bump(u, 0.76, 0.04) + 0.3 * bump(u, 0.9, 0.09)), { nu: 11, nv: 6, col: (o, u) => { const k = 0.8 - 0.35 * (bump(u, 0.47, 0.03) + bump(u, 0.76, 0.03)) + 0.35 * bump(u, 0.55, 0.04); o[0] = o[1] = o[2] = k; } });
        c.hair(f0, 0, 34, 31 + s, (p, n, R) => [[n[0], n[1] - 0.2, n[2] + 0.7], 0.02 + 0.03 * R(), 0.002, SPH0, SPH1]);
      }
      G0.head = c.geo(); }
    // ---- under it: the breast plate, the hips of the eight legs, the stalk the abdomen hangs on
    { const c = new Clay();
      c.sweep((x, y, z) => { let d = S.ell(x, y, z, 0, -0.045, 0.0, 0.105, 0.05, 0.215); d = sn(d, S.cap(x, y, z, 0, 0.035, -0.12, 0, 0.09, -0.3, 0.03), 0.03); return d; }, [[0, -0.03, 0.15], [0, -0.03, -0.1], [0, 0.07, -0.25]], { nu: 6, nv: 10, c0: 2, c1: 1, col: (o, x, y, z) => { const k = 0.55 + 0.2 * vn(x * 30, y * 30, z * 30); o[0] = o[1] = o[2] = k; } });
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const z = 0.2 - i * 0.14; c.tube([[s * 0.05, -0.04, z * 0.75], [s * 0.12, -0.02, z * 0.93], [s * 0.185, 0.02, z]], (u) => 0.043 * (0.75 + 0.45 * sin(PI * min(1, u * 1.15))), { nu: 3, nv: 7, open0: true, open1: true, col: (o, u, a) => { const k = 0.75 - 0.3 * bump(u, 1, 0.12) + 0.12 * cos(a); o[0] = o[1] = o[2] = k; } }); }
      G0.breast = c.geo(); }
    // ---- the abdomen: egg-shaped, high before and drawn down behind, sagging, puckered where its muscles pull; two spinnerets
    const sac = (x, y, z) => {
      let d = S.ell(x, y, z, 0, 0.0, -0.02, 0.325, 0.275, 0.43);
      d = sn(d, S.ell(x, y, z, 0, 0.075, 0.13, 0.265, 0.225, 0.25), 0.12); d = sn(d, S.ell(x, y, z, 0, -0.09, -0.38, 0.105, 0.09, 0.12), 0.09);
      for (const s of [-1, 1]) for (const [px, pz] of [[0.09, 0.16], [0.105, 0.0], [0.09, -0.15]]) { const q = (x - s * px) * (x - s * px) + (z - pz) * (z - pz); if (y > 0) d += 0.017 * Math.exp(-q * 900); }
      d += 0.0075 * sin(z * 46 + 3 * vn(x * 5, y * 5, z * 5)) * ss(0.12, -0.12, y) * ss(0.42, 0.1, abs(z)) + 0.02 * (vn(x * 6.5 + 3, y * 6.5, z * 6.5) - 0.5) + 0.006 * (vn(x * 21, y * 21, z * 21) - 0.5);
      return d;
    };
    { const c = new Clay();
      const i0 = c.sweep(sac, [[0, 0.05, 0.16], [0, 0.03, 0], [0, -0.03, -0.26]], { nu: 12, nv: 26, c0: 5, c1: 4, girth: 1.8, ao: 0.07, col: (o, x, y, z, nx, ny, nz, sh, u, a) => {
        const n = fbm(x * 9, y * 9, z * 9), m = vn(x * 40, y * 40, z * 40), ax = abs(x) + 0.03 * (n - 0.5), up = ss(-0.05, 0.16, y);
        // (a dark leaf down its back with a pale, notched edge; the red it warns with sunk in the middle of that)
        const w = 0.15 * (1 - 0.55 * ss(0.05, -0.4, z)) * (1 + 0.24 * cos(z * 42)), leaf = ss(w + 0.03, w - 0.015, ax) * up * ss(0.33, 0.24, z), rim = bump(ax, w + 0.024, 0.017) * up * ss(0.33, 0.24, z), red = up * max(bump(z, 0.09, 0.055) * ss(0.075, 0.035, ax), bump(z, -0.1, 0.085) * ss(0.055 + 0.03 * cos(z * 42), 0.02, ax));
        let k = (0.92 + 0.6 * (n - 0.5) + 0.2 * (m - 0.5)) * (1 - 0.42 * leaf) * (0.8 + 0.2 * up); o[0] = k * (1 + 0.95 * rim); o[1] = k * (1 + 0.78 * rim); o[2] = k * (1 + 0.5 * rim);
        if (red > 0.02) { o[0] = lerp(o[0], 1.75, red * 0.8); o[1] = lerp(o[1], 0.42, red * 0.85); o[2] = lerp(o[2], 0.34, red * 0.85); }
      } });
      c.hair(i0, 0, 410, 5, (p, n, R) => (n[2] > 0.75 ? null : [[n[0] * 0.75 + (R() - 0.5) * 0.3, n[1] * 0.75 + 0.05, n[2] * 0.6 - 0.8], 0.045 + 0.055 * R() * R(), 0.0035, SPH0, SPH1]));
      for (const [x, y, l] of [[-0.035, -0.12, 0.1], [0.035, -0.12, 0.1], [-0.018, -0.075, 0.06], [0.018, -0.075, 0.06]]) c.tube([[x * 0.8, y, -0.44], [x * 1.1, y - 0.01, -0.44 - l * 0.6], [x * 0.9, y + 0.012, -0.44 - l]], (u) => 0.021 * (1 - 0.55 * u) * (1 + 0.12 * sin(u * 24)), { nu: 3, nv: 6, col: (o, u) => { o[0] = o[1] = o[2] = 0.8 - 0.35 * u; } });
      G0.sac = c.geo(); }
    // ---- a leg: the thigh (its root narrow, swollen, a knee-cap at the end), the shin and the foot in three lengths, dark at each joint
    const band = (u, at) => { let k = 0; for (const [p, w] of at) k = max(k, bump(u, p, w)); return k; };
    { const c = new Clay();
      const rad = (u) => 0.0255 + 0.0215 * bump(u, 0.27, 0.2) + 0.007 * bump(u, 0.62, 0.22) - 0.0075 * bump(u, 0.1, 0.04) - 0.009 * bump(u, 0.79, 0.035) + 0.0085 * bump(u, 0.93, 0.09);
      const i0 = c.tube([[-0.03, -0.004, 0], [0.12, 0.012, 0], [0.33, 0.022, 0], [0.46, 0.01, 0], [0.565, 0, 0]], rad, { nu: 11, nv: 8, open0: true, open1: true, warp: (k) => k + 0.035 * sin(k * TAU * 1.5), col: (o, u, a, x, y, z) => { const j = band(u, [[0.1, 0.03], [0.79, 0.028]]), p = bump(u, 0.71, 0.045) + 0.7 * bump(u, 0.9, 0.05), n = fbm(x * 20, y * 20, z * 20); const k = (0.86 + 0.5 * (n - 0.5) + 0.14 * cos(a)) * (1 - 0.6 * j); o[0] = k * (1 + 0.75 * p); o[1] = k * (1 + 0.55 * p); o[2] = k * (1 + 0.3 * p); } });
      c.hair(i0, 0, 54, 71, (p, n, R) => [[0.75, n[1] * 0.8, n[2] * 0.8], 0.034 + 0.05 * R() * R(), 0.0026, SPH0, SPH1]);
      for (const [x, s, l] of [[0.16, 1, 0.075], [0.3, -1, 0.085], [0.42, 1, 0.07], [0.35, 0.2, 0.08]]) c.spike([x, 0.035, s * 0.018], nrm([0.45, 0.8, s * 0.6]), l, 0.0045, { c0: [0.22, 0.2, 0.2], c1: [0.5, 0.45, 0.4], bend: [0.02, 0, 0], segs: 2 });
      G0.up = c.geo(); }
    { const c = new Clay();
      const rad = (u) => (0.0275 * (1 - u) + 0.0085) * (0.72 + 0.28 * ss(0, 0.07, u)) * (1 + 0.16 * bump(u, 0.12, 0.09)) * (1 - 0.24 * band(u, [[0.41, 0.02], [0.81, 0.016]])) * (1 + 0.2 * bump(u, 0.455, 0.03));
      const i0 = c.tube(SHIN, rad, { nu: 13, nv: 7, open1: true, col: (o, u, a, x, y, z) => { const j = band(u, [[0.0, 0.03], [0.41, 0.018], [0.81, 0.014]]), p = bump(u, 0.06, 0.03) + 0.8 * bump(u, 0.3, 0.05) + 0.8 * bump(u, 0.62, 0.06), n = vn(x * 34, y * 34, z * 34); const k = (0.88 - 0.42 * u + 0.4 * (n - 0.5)) * (1 - 0.6 * j); o[0] = k * (1 + 0.7 * p); o[1] = k * (1 + 0.5 * p); o[2] = k * (1 + 0.28 * p); } });
      c.hair(i0, 0, 58, 91, (p, n, R) => [[0.85, n[1] * 0.75 - 0.05, n[2] * 0.75], 0.03 + 0.045 * R() * R(), 0.0024, SPH0, SPH1]);
      for (const [x, y, s, l] of [[0.1, 0.03, 1, 0.075], [0.22, 0.03, -1, 0.085], [0.33, -0.02, 1, 0.07], [0.47, 0.0, -1, 0.07]]) c.spike([x, y, s * 0.014], nrm([0.6, y > 0 ? 0.7 : -0.7, s * 0.55]), l, 0.004, { c0: [0.22, 0.2, 0.2], c1: [0.5, 0.45, 0.4], bend: [0.02, 0, 0], segs: 2 });
      for (const s of [-1, 1]) c.spike([0.875, -0.108, s * 0.006], nrm([0.62, -0.2, s * 0.5]), 0.05, 0.0062, { sides: 4, segs: 3, c0: [0.3, 0.26, 0.24], c1: [0.12, 0.1, 0.1], bend: [0.004, -0.03, 0] });
      G0.kn = c.geo(); }
    // ---- a jaw (hung from its joint): a swollen base, furred, and the fang folded down out of it
    { const c = new Clay();
      const i0 = c.sweep((x, y, z) => sn(S.ell(x, y, z, 0, -0.005, 0.028, 0.05, 0.078, 0.058), S.ell(x, y, z, 0, -0.06, 0.03, 0.037, 0.04, 0.036), 0.03), [[0, 0.03, 0.026], [0, -0.055, 0.03]], { nu: 5, nv: 10, c0: 2, c1: 2, up: [0, 0, 1], girth: 0.3, ao: 0.02, col: (o, x, y, z) => { const n = fbm(x * 30, y * 30, z * 30), k = 0.72 + 0.4 * (n - 0.5) - 0.25 * ss(-0.03, -0.09, y); o[0] = k * 1.1; o[1] = k; o[2] = k * 0.92; } });
      c.hair(i0, 0, 80, 41, (p, n, R) => (n[2] < -0.3 ? null : [[n[0] * 0.7, n[1] * 0.4 - 0.75, n[2] * 0.7], 0.03 + 0.04 * R(), 0.0022, SPH0, SPH1]));
      G0.jaw = c.geo();
      const f = new Clay(); f.spike([0, -0.082, 0.044], nrm([0, -0.75, 0.5]), 0.135, 0.0185, { sides: 7, segs: 5, pow: 0.7, c0: [0.2, 0.1, 0.07], c1: [0.06, 0.045, 0.045], bend: [0, -0.02, -0.075] }); G0.fang = f.geo(); }
    { const c = new Clay(), at = (x, y) => { let z = 0.08; for (let i = 0; i < 30; i++) { const d = shield(x, y, z); if (d > -0.0008) break; z -= d * 0.9; } return z; };
      for (const s of [-1, 1]) for (const [x, y, r, l] of [[0.0275, 0.098, 0.0235, 0.6], [0.068, 0.092, 0.0145, 0.55], [0.031, 0.13, 0.0125, 0.55], [0.072, 0.122, 0.013, 0.55]]) { const z = at(x * s, y); eyeball(c, [x * s, y, z - r * 0.3], nrm([s * (x > 0.05 ? 0.75 : 0.14), y > 0.11 ? 0.42 : 0.05, 1]), r, l, { n: r > 0.02 ? 11 : 8, m: r > 0.02 ? 4 : 3 }); }
      G0.eyes = c.geo(); }
    return G0;
  });
  const FAN = [0.86, 0.3, -0.3, -0.84]; // (how far before or behind it each pair of legs reaches out)
  PLAN.spider = function (root, M, def) {
    const g = shapes(spiderGeo); dress(M, 'fb_shell', { lum: 2.05, lift: 1.8, rim: 2, skin: { roughness: 0.5 }, sec: { roughness: 0.2 } });
    const body = joint(root, 0, 0.5, 0); put(body, g.breast, M.skin);
    const abd = joint(body, 0, 0.14, -0.49); put(abd, g.sac, M.skin);
    const head = joint(body, 0, 0.05, 0.15); put(head, g.head, M.skin); eyes(head, g.eyes, M, 0.0115, 0.1, 0.05);
    const fangs = [], legs = [];
    for (const s of [-1, 1]) { const f = joint(head, s * 0.058, -0.045, 0.165); put(f, g.jaw, M.skin); put(f, g.fang, M.sec); fangs.push(f); }
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const hip = joint(body, s * 0.18, 0.02, 0.2 - i * 0.14); hip.rotation.y = s > 0 ? -FAN[i] : PI + FAN[i];
      const up = joint(hip, 0, 0, 0); up.rotation.z = 0.7; const w = i === 0 ? 1.14 : i === 3 ? 1.08 : 0.98; put(up, g.up, M.skin).scale.set(1, w, w);
      const kn = joint(up, 0.55, 0, 0); kn.rotation.z = -1.9; put(kn, g.kn, M.skin).scale.set(1, w, w);
      legs.push({ hip, up, kn, ph: i * 1.3 + (s > 0 ? PI : 0), z: 0.2 - i * 0.14 + 0.65 * sin(FAN[i]) });
    }
    mark(root, M, def.variant, 'spider', {
      sac: [g.sac, (p) => ss(-0.32, -0.5, p[2]), (p, n) => ss(0.1, 0.6, n[1]) * ss(0.3, 0.12, abs(p[0]))], head: [g.head, (p) => ss(0.28, 0.4, p[2]), (p, n) => ss(0.2, 0.7, n[1]) * 0.6],
      up: [g.up, (p) => 0.55 * ss(0.4, 0.56, p[0]), null], kn: [g.kn, (p) => max(ss(0.42, 0.75, p[0]), 0.55 * ss(0.1, 0, p[0])), null], jaw: [g.jaw, (p) => 0.5 * ss(-0.02, -0.08, p[1]), null], breast: [g.breast, null, null],
    }, {
      sac: [abd, { g: g.sac, w: (p, n) => ss(0.35, 0.75, n[1]) * ss(0.27, 0.12, abs(p[0])), line: [[0, 0.3, 0.2], [0.03, 0.15, -0.42]], rib: 0.42, ribs: 5 }],
      head: [head, { g: g.head, k: 0.55, n: 0.6, w: (p, n) => ss(0.4, 0.8, n[1]) * ss(0.1, 0.02, p[2]), line: [[0.01, 0.1, 0.05], [0, 0.09, -0.24]], rib: 0.13, ribs: 3, horns: [-1, 1].flatMap((s) => [[[s * 0.075, 0.09, 0.05], [s * 0.42, 0.75, -0.25], 0.23, 0.03, [s * 0.02, -0.02, -0.13]], [[s * 0.105, 0.06, -0.02], [s * 0.8, 0.5, -0.3], 0.12, 0.02, [0, 0.0, -0.06]]]) }],
    });
    return {
      J: { body, head, legs, fangs }, h: 0.8, r: 0.6, abd, noCore: true,
      hits: [].concat(balls(head, 'head', [[0, 0.02, 0.06, 0.22]]), balls(abd, 'body', [[0, 0.01, -0.08, 0.343]]), balls(body, 'body', [[0, -0.03, 0, 0.135]]), ...legs.map((l) => balls(l.up, 'body', [[0.42, 0.01, -0.01, 0.109]]))),
      orn: { head, back: body, backZ: [-0.6, -0.3], backY: 0.42 },
      animate(a) {
        const rx = -a.wind * 0.3 + a.atk * 0.3, dy = -a.wind * 0.2;
        // (its feet stay where the floor is as it crouches and as it rears: each knee gives as much as its hip has moved)
        for (const l of legs) { const s = sin(a.walk * 1.6 + l.ph); l.up.rotation.z = 0.7 + max(0, s) * 0.35 * a.mv + cl((l.z * rx - dy) * 1.5, -0.5, 0.6); l.hip.rotation.x = s * 0.25 * a.mv; }
        body.position.y = 0.5 + dy + sin(a.walk * 3.2) * 0.02;
        body.rotation.x = rx;
        fangs[0].rotation.z = 0.12 + sin(a.t * 8) * 0.1 + a.atk * 0.45 + a.wind * 0.25; fangs[1].rotation.z = -fangs[0].rotation.z; for (const f of fangs) f.rotation.x = -0.75 * a.wind - 0.35 * a.atk;
        abd.position.y = 0.14 + sin(a.t * 3) * 0.02; const br = 0.012 * sin(a.t * 2.3); abd.scale.set(1 + br, 1 + br, 1 - br * 0.5); abd.rotation.x = 0.05 * sin(a.t * 1.7) - 0.12 * a.wind;
      },
    };
  };

  // ================================================================ 甲殻虫
  // where the corners go round its back: two in the seam, four to each furrow of the wing-cases, few underneath
  const FUR_N = 7, FUR_A = 1.5, ringOf = (H) => { const L = H.concat([PI]), T = []; for (let i = L.length - 1; i > 0; i--) T.push(-L[i]); T.push(0); for (const v of L.slice(1)) T.push(v); return T.map((v) => v + PI); };
  const CASE_A = (() => { const H = [0, 0.016, 0.055]; for (let i = 0; i < FUR_N; i++) for (const o of [0.34, 0.5, 0.66, 1]) { const a = (i + o) / FUR_N * FUR_A; if (a > 0.07) H.push(a); } H.push(1.56, 1.66, 1.8, 2.2, 2.7); return ringOf(H); })();
  // a shin and foot, the foot flat on the floor as it stands (from the knee, along +x)
  const BSHIN = [[0, 0, 0], [0.25, 0.02, 0], [0.5, 0.012, 0], [0.72, 0, 0]], BFOOT = [[0.715, 0, 0], [0.787, 0.026, 0], [0.848, 0.096, 0], [0.892, 0.174, 0]];
  const beetleGeo = () => gk('beetle', () => {
    const S = SS(), sn = S.smin, sx = S.smax, G0 = {}, CY = -0.06;
    // ---- the wing-cases, shut: furrowed from end to end, their outer edge rolled under, the tips a little apart; old knocks in them
    const KNOCKS = [[0.5, 0.18, -0.18, 0.13, 0.03], [-0.3, 0.38, -0.55, 0.1, 0.024], [-0.56, -0.08, 0.1, 0.09, 0.05], [0.42, 0.02, -0.72, 0.09, 0.035]];
    const cases = (x, y, z) => {
      const th = atan2(abs(x), y - CY), e = ss(-0.98, -0.72, z) * ss(0.42, 0.2, z), ph = th / FUR_A * FUR_N;
      let d = S.ell(x, y, z, 0, CY, -0.3, 0.625, 0.565, 0.7); d = sn(d, S.ell(abs(x), y, z, 0.32, 0.06, 0.05, 0.25, 0.24, 0.24), 0.12);
      d = sx(d, -(y + 0.15), 0.05) - 0.026 * bump(y, -0.11, 0.035) + 0.014 * bump(y, -0.035, 0.025);
      if (th < FUR_A + 0.05) d += 0.0165 * e * pow(0.5 + 0.5 * cos((ph - 0.5) * TAU), 3);
      const w = 0.012 + 0.05 * ss(-0.8, -1.0, z); if (y > 0 && abs(x) < w * 3) d += 0.034 * Math.exp(-(x / w) * (x / w)); // (the seam)
      for (const [a, b, c, r, k] of KNOCKS) { const q = (x - a) * (x - a) + (y - b) * (y - b) + (z - c) * (z - c); if (q < r * r * 6) d += k * Math.exp(-q / (r * r)) * (0.6 + 0.8 * vn(x * 30, y * 30, z * 30)); }
      return d + 0.006 * (vn(x * 14, y * 14, z * 14) - 0.5);
    };
    { const c = new Clay();
      c.sweep(cases, [[0, CY, 0.12], [0, CY, -0.3], [0, CY, -0.66]], { straight: true, nu: 13, nv: CASE_A.length - 1, ang: (v) => CASE_A[Math.round(v * (CASE_A.length - 1))], c0: 1, c1: 5, girth: 3.2, ao: 0.035, aoK: 0.75, eps: 0.0014, h: 0.006, col: (o, x, y, z, nx, ny, nz) => {
        const n = fbm(x * 7, y * 7, z * 7), m = vn(x * 34, y * 34, z * 34), th = atan2(abs(x), y - CY), ph = th / FUR_A * FUR_N, val = th < FUR_A ? pow(0.5 + 0.5 * cos((ph - 0.5) * TAU), 2) : 0;
        const low = ss(0.12, -0.12, y), sc = max(ss(0.985, 1, sin(x * 31 + z * 47 + 5 * vn(x * 3, y * 3, z * 3))), ss(0.99, 1, sin(z * 38 - x * 53 + y * 11))) * ss(0.45, 0.7, vn(x * 5 + 9, y * 5, z * 5));
        const k = (0.86 + 0.7 * (n - 0.5) + 0.22 * (m - 0.5)) * (1 - 0.38 * val), dirt = low * ss(0.35, 0.6, vn(x * 11, y * 11, z * 11)) * 0.7;
        o[0] = lerp(k * (1 + 0.5 * bump(y, -0.11, 0.05)), 1.1 * (0.6 + 0.5 * m), dirt) + 0.55 * sc; o[1] = lerp(k * (1 + 0.22 * bump(y, -0.11, 0.05)), 0.78 * (0.6 + 0.5 * m), dirt) + 0.45 * sc; o[2] = lerp(k * 0.96, 0.5 * (0.6 + 0.5 * m), dirt) + 0.35 * sc;
      } });
      G0.cases = c.geo(); }
    // ---- the shield before them: broad, its rim rolled all round, two knobs and a ridge run out to a blunt spur over the head
    const shield = (x, y, z) => {
      const ax = abs(x); let d = S.ell(x, y, z, 0, -0.06, 0.36, 0.555, 0.42, 0.34); d = sn(d, S.ell(ax, y, z, 0.2, 0.245, 0.42, 0.11, 0.085, 0.13), 0.06);
      d = sn(d, S.cone(x, y, z, 0, 0.24, 0.42, 0, 0.42, 0.71, 0.075, 0.03), 0.07);
      d = sx(d, -(y + 0.16), 0.045); const r = hypot(x / 0.555, (z - 0.36) / 0.34);
      d -= 0.024 * bump(r, 0.985, 0.06) * ss(0.3, 0.1, y); d += 0.014 * bump(r, 0.86, 0.05) * (y > -0.1 ? 1 : 0); d -= 0.02 * bump(z, 0.075, 0.03); d += 0.02 * Math.exp(-(x / 0.03) * (x / 0.03)) * ss(0.4, 0.3, z) * (y > 0 ? 1 : 0);
      return d + 0.012 * (vn(x * 9, y * 9, z * 9) - 0.5) + 0.005 * (vn(x * 28, y * 28, z * 28) - 0.5);
    };
    { const c = new Clay(), top = ringOf([0, 0.09, 0.2, 0.34, 0.5, 0.68, 0.88, 1.08, 1.28, 1.44, 1.56, 1.68, 1.84, 2.2, 2.7]);
      const i0 = c.sweep(shield, [[0, -0.06, 0.16], [0, -0.06, 0.36], [0, -0.05, 0.54]], { straight: true, nu: 8, nv: top.length - 1, ang: (v) => top[Math.round(v * (top.length - 1))], c0: 4, c1: 7, girth: 3, ao: 0.05, aoK: 0.8, col: (o, x, y, z) => {
        const n = fbm(x * 8 + 3, y * 8, z * 8), m = vn(x * 40, y * 40, z * 40), r = hypot(x / 0.555, (z - 0.36) / 0.34), pit = ss(0.35, 0.2, vn(x * 26, y * 26, z * 26)), k = (0.8 + 0.7 * (n - 0.5) + 0.2 * (m - 0.5)) * (1 - 0.35 * pit), rim = bump(r, 1, 0.08) * ss(0.14, 0.0, y) * ss(-0.17, -0.12, y), worn1 = ss(0.36, 0.46, y) * 0.6;
        o[0] = k * (1 + 0.55 * rim + worn1); o[1] = k * (1 + 0.25 * rim + worn1 * 0.8); o[2] = k * (0.96 + worn1 * 0.6);
      } });
      // (a fringe of bristles out from under its edge)
      for (let i = 0; i < 90; i++) { const R = dice(500 + i), a = PI * (0.02 + 0.96 * R()), sx1 = cos(a), sz = sin(a), p = [sx1 * 0.545, -0.13 - 0.03 * R(), 0.36 + sz * 0.32]; c.spike(p, nrm([sx1 * 0.8 + (R() - 0.5) * 0.4, -0.55, sz * 0.8 + (R() - 0.5) * 0.4]), 0.05 + 0.05 * R(), 0.0045, { c0: [0.9, 0.55, 0.3], c1: [1.7, 1.05, 0.55] }); }
      G0.shield = c.geo(); }
    // ---- its underside: belly plates lapped one over another, the sockets of the legs
    { const c = new Clay();
      c.sweep((x, y, z) => S.ell(x, y, z, 0, -0.11, -0.2, 0.5, 0.21, 0.74) - 0.02 * (((z * 7.4 + 40) % 1)) * ss(0.02, -0.1, z) + 0.01 * (vn(x * 9, y * 9, z * 9) - 0.5), [[0, -0.12, 0.35], [0, -0.12, -0.75]], { straight: true, nu: 10, nv: 10, c0: 1, c1: 2, girth: 1.8, col: (o, x, y, z) => { const k = (0.55 + 0.3 * vn(x * 16, y * 16, z * 16)) * (z < -0.05 ? 0.72 + 0.4 * ((z * 7.4 + 40) % 1) : 1); o[0] = k * 1.25; o[1] = k * 0.95; o[2] = k * 0.78; } });
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const z = 0.35 - i * 0.4; c.tube([[s * 0.2, -0.24, z * 0.9], [s * 0.4, -0.2, z * 0.97], [s * 0.565, -0.1, z]], (u) => 0.105 * (0.8 + 0.35 * sin(PI * min(1, u * 1.1))), { nu: 4, nv: 7, open0: true, col: (o, u, a) => { const k = 0.62 - 0.25 * bump(u, 1, 0.14) + 0.14 * cos(a); o[0] = k * 1.1; o[1] = k; o[2] = k * 0.95; } }); }
      G0.belly = c.geo(); }
    // ---- the head, small and low, a scoop of a lip before it and the horn standing off it; the feelers
    const skull = (x, y, z) => { const ax = abs(x); let d = S.ell(x, y, z, 0, -0.02, 0.06, 0.215, 0.155, 0.22); d = sn(d, S.ell(x, y, z, 0, -0.045, 0.24, 0.155, 0.045, 0.1), 0.05); d = sn(d, S.ell(ax, y, z, 0.17, 0.02, 0.13, 0.055, 0.055, 0.075), 0.03); d = sn(d, S.ell(x, y, z, 0, 0.09, 0.13, 0.1, 0.075, 0.1), 0.05); return d + 0.008 * (vn(x * 22, y * 22, z * 22) - 0.5); };
    { const c = new Clay(), tone = (o, k, w) => { o[0] = k * (1 + 0.4 * w); o[1] = k * (1 + 0.22 * w); o[2] = k * (1 + 0.05 * w); };
      c.sweep(skull, [[0, -0.01, -0.06], [0, 0.0, 0.1], [0, -0.04, 0.26]], { nu: 8, nv: 18, c0: 2, c1: 4, girth: 1.1, ao: 0.03, col: (o, x, y, z) => { const n = fbm(x * 16, y * 16, z * 16); tone(o, 0.72 + 0.6 * (n - 0.5), ss(0.24, 0.34, z)); } });
      const H = [[0, 0.06, 0.12], [0, 0.17, 0.27], [0, 0.34, 0.37], [0, 0.52, 0.36], [0, 0.6, 0.31]];
      c.tube(H, (u, a) => (0.082 * pow(1 - u, 0.8) + 0.028) * (1 + 0.1 * cos(a * 2) + 0.05 * sin(u * 40) * (1 - u) + 0.35 * bump(u, 0, 0.12)), { nu: 12, nv: 9, open0: true, col: (o, u, a, x, y, z) => tone(o, 0.62 + 0.5 * (vn(x * 26, y * 26, z * 26) - 0.5) + 0.25 * u, 0.2 + 0.7 * u) });
      for (const s of [-1, 1]) { c.spike([s * 0.008, 0.575, 0.325], nrm([s * 0.75, 0.75, -0.35]), 0.17, 0.034, { sides: 7, segs: 5, bend: [-s * 0.035, 0.05, -0.02], c0: [0.9, 0.78, 0.68], c1: [1.7, 1.45, 1.2] }); c.spike([s * 0.02, 0.29, 0.38], nrm([s * 0.9, 0.35, 0.35]), 0.05, 0.022, { sides: 5, segs: 2, c0: [0.7, 0.66, 0.62], c1: [1.3, 1.15, 1] });
        // (a feeler: a long first joint, a bent whip of small ones, three leaves at its end)
        const P = [[s * 0.1, -0.05, 0.24], [s * 0.21, -0.02, 0.33], [s * 0.3, 0.05, 0.37], [s * 0.35, 0.05, 0.45]]; c.tube(P, (u) => 0.0125 * (1 + 0.28 * sin(u * 52)) * (u < 0.35 ? 1.25 : 1), { nu: 12, nv: 5, open0: true, col: (o, u) => tone(o, 0.6 + 0.3 * u, 0.7) });
        for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.42; c.spike([s * 0.35, 0.05, 0.445], nrm([s * (0.35 + a), -0.1, 1]), 0.125, 0.021, { sides: 5, segs: 4, flat: 0.35, rad: (u) => 0.45 + 1.0 * sin(PI * min(1, u * 0.95 + 0.05)), c0: [1.0, 0.62, 0.4], c1: [1.5, 0.95, 0.6] }); }
        // (the small jaws' fingers below)
        c.tube([[s * 0.08, -0.1, 0.24], [s * 0.1, -0.16, 0.31], [s * 0.07, -0.2, 0.33]], (u) => 0.017 * (1 - 0.4 * u) * (1 + 0.2 * sin(u * 20)), { nu: 5, nv: 5, col: (o) => tone(o, 0.6, 0.8) }); }
      c.hair(0, c.ni, 60, 61, (p, n, R) => (p[2] < 0.1 || n[1] > 0.6 ? null : [[n[0] * 0.6, -0.4, 1], 0.03 + 0.04 * R(), 0.0035, [0.9, 0.55, 0.3], [1.7, 1.05, 0.55]]));
      G0.head = c.geo(); }
    { const c = new Clay(); for (const s of [-1, 1]) eyeball(c, [s * 0.187, 0.03, 0.162], nrm([s * 0.75, 0.3, 0.6]), 0.037, 0.4, { n: 10, m: 5, sq: [1, 1.25], deep: 0.8 }); G0.eyes = c.geo(); }
    // ---- a jaw: thick at its root, bent in on itself, saw-toothed on its inner side
    for (const s of [-1, 1]) { const c = new Clay(), P = [[0, 0, -0.05], [s * 0.095, 0.01, 0.09], [s * 0.15, 0.0, 0.24], [s * 0.1, -0.012, 0.36], [s * 0.02, -0.02, 0.42]], L = line(P), tn = (o, k) => { o[0] = k * 1.05; o[1] = k * 0.92; o[2] = k * 0.85; };
      c.tube(P, (u, a) => (0.062 * pow(1 - u, 0.72) + 0.005) * (1 + 0.12 * cos(a * 2)), { nu: 11, nv: 9, flat: 0.72, col: (o, u, a, x, y, z) => tn(o, (0.13 + 0.07 * vn(x * 40, y * 40, z * 40)) * (1 - 0.4 * u) + 0.16 * bump(u, 0.25, 0.2)) });
      for (const [u, l] of [[0.36, 0.05], [0.5, 0.075], [0.62, 0.04], [0.73, 0.055]]) { const [p, t] = L.at(u), n = nrm([-s * abs(t[2]), 0, s * t[0]]); c.spike(add3(p, n, 0.016), nrm(add3(n, t, 0.35)), l, 0.021, { sides: 5, segs: 2, c0: [0.2, 0.16, 0.14], c1: [0.36, 0.3, 0.25] }); }
      G0['jaw' + s] = c.geo(); }
    // ---- a leg: a stout thigh, a shin flattened to dig with a comb of teeth along it, a thin foot of five joints with two hooks
    { const c = new Clay();
      const i0 = c.tube([[-0.05, -0.01, 0], [0.14, 0.02, 0], [0.32, 0.02, 0], [0.47, 0, 0]], (u) => 0.052 + 0.036 * bump(u, 0.42, 0.3) + 0.012 * bump(u, 0.93, 0.07) - 0.014 * bump(u, 0.82, 0.05) - 0.05 * ss(0.93, 1.02, u), { nu: 10, nv: 8, warp: (k) => pow(k, 0.85), open0: true, flat: 1.08, col: (o, u, a, x, y, z) => { const n = fbm(x * 14, y * 14, z * 14), k = 0.74 + 0.6 * (n - 0.5) + 0.12 * cos(a) - 0.25 * bump(u, 0.82, 0.05), w = bump(u, 0.96, 0.06); o[0] = k * (1.02 + 0.5 * w); o[1] = k * (1 + 0.3 * w); o[2] = k * 0.96; } });
      c.hair(i0, 0, 30, 81, (p, n, R) => (n[1] > 0 ? null : [[0.5, -0.8, n[2]], 0.035 + 0.03 * R(), 0.004, [0.9, 0.55, 0.3], [1.6, 1, 0.5]])); G0.up = c.geo(); }
    { const c = new Clay(), tone = (o, k, w) => { o[0] = k * (1 + 0.45 * w); o[1] = k * (1 + 0.24 * w); o[2] = k; };
      const i0 = c.tube(BSHIN, (u, a) => (0.034 + 0.02 * ss(0.2, 0.85, u) - 0.014 * bump(u, 0.04, 0.05)) * (1 - 0.62 * ss(0.93, 1, u)) * (1 - 0.4 * ss(0.03, 0, u)) * (1 + 0.16 * cos(a * 2)), { nu: 10, nv: 7, warp: (k) => k * (1.18 - 0.18 * k), flat: 1.25, col: (o, u, a, x, y, z) => tone(o, 0.76 + 0.6 * (fbm(x * 14, y * 14, z * 14) - 0.5) - 0.2 * u, 0.4 * ss(0.7, 1, u)) });
      for (const [x, l] of [[0.3, 0.065], [0.45, 0.085], [0.6, 0.1]]) c.spike([x, -0.05, 0], nrm([0.45, -0.95, 0]), l, 0.026, { sides: 5, segs: 3, bend: [0.02, 0, 0], c0: [0.5, 0.46, 0.44], c1: [1.2, 1, 0.8] });
      for (const s of [-1, 1]) { c.spike([0.71, -0.03, s * 0.025], nrm([0.8, -0.6, s * 0.5]), 0.1, 0.018, { sides: 5, segs: 2, c0: [0.5, 0.46, 0.44], c1: [1.2, 1, 0.8] }); for (const x of [0.22, 0.38, 0.54, 0.66]) c.spike([x, 0.045, s * 0.02], nrm([0.7, 0.55, s * 0.5]), 0.045, 0.008, { c0: [0.5, 0.4, 0.3], c1: [1.3, 0.9, 0.55] }); }
      c.tube(BFOOT, (u) => 0.0215 * (0.72 + 0.42 * abs(cos(u * PI * 5))) , { nu: 10, nv: 4, col: (o, u, a, x, y, z) => tone(o, 0.5 + 0.4 * (1 - ((u * 4.99) % 1)), 0.5) });
      for (const s of [-1, 1]) c.spike([0.888, 0.168, s * 0.008], nrm([0.25, 0.75, s * 0.55]), 0.085, 0.0125, { sides: 5, segs: 4, bend: [0.055, -0.02, 0], c0: [0.4, 0.34, 0.3], c1: [0.16, 0.13, 0.12] });
      G0.kn = c.geo(); }
    return G0;
  });
  PLAN.beetle = function (root, M, def) {
    const g = shapes(beetleGeo); dress(M, 'fb_shell', { lum: 1.35, lift: 1.65, rim: 2, skin: { roughness: 0.44 }, sec: { roughness: 0.32 }, eye: 1.3 });
    const body = joint(root, 0, 0.6, 0); put(body, g.cases, M.skin); put(body, g.shield, M.skin); put(body, g.belly, M.skin);
    const head = joint(body, 0, 0, 0.85); const sk = joint(head, 0, 0.02, -0.12); put(sk, g.head, M.skin); eyes(sk, g.eyes, M, 0.05, 0.1, 0.22);
    const mand = [], legs = [];
    for (const s of [-1, 1]) { const m = joint(head, s * 0.13, -0.09, 0.1); put(m, g['jaw' + s], M.sec); mand.push(m); }
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const hip = joint(body, s * 0.55, -0.1, 0.35 - i * 0.4), fan = [0.42, -0.12, -0.62][i]; hip.rotation.y = s > 0 ? -fan : PI + fan;
      const up = joint(hip, 0, 0, 0); up.rotation.z = 0.5; put(up, g.up, M.skin); const kn = joint(up, 0.45, 0, 0); kn.rotation.z = -1.6; put(kn, g.kn, M.skin);
      legs.push({ up, hip, kn0: kn, ph: i * 2 + (s > 0 ? PI : 0), z: 0.35 - i * 0.4 + 0.9 * sin(fan) });
    }
    mark(root, M, def.variant, 'beetle', {
      cases: [g.cases, null, (p, n) => ss(0.15, 0.7, n[1])], shield: [g.shield, null, (p, n) => ss(0.2, 0.7, n[1]) * 0.8], head: [g.head, (p) => ss(0.25, 0.6, p[1]), null], up: [g.up, null, null], kn: [g.kn, (p) => ss(0.35, 0.8, p[0]), null], belly: [g.belly, null, null],
    }, {
      cases: [body, { g: g.cases, k: 1.45, n: 1.1, w: (p, n) => ss(0.4, 0.8, n[1]) * ss(0.2, 0.0, p[2]), line: [[0.02, 0.5, 0.0], [0.05, 0.25, -0.88]], rib: 0.72, ribs: 5 }],
      shield: [body, { g: g.shield, k: 1.15, n: 0.55, w: (p, n) => ss(0.4, 0.8, n[1]) * ss(0.12, 0.2, abs(p[0])), line: [[0.03, 0.34, 0.3], [0.03, 0.3, 0.16]], rib: 0.5, ribs: 1, horns: [-1, 1].flatMap((s) => [[[s * 0.33, 0.2, 0.5], [s * 0.45, 0.45, 0.8], 0.36, 0.062, [-s * 0.08, 0.1, -0.02]], [[s * 0.47, 0.02, 0.42], [s * 0.9, 0.15, 0.5], 0.2, 0.045, [0, 0.06, 0]]]) }],
    });
    return {
      J: { body, head, mand, legs }, h: 1.3, r: 0.95, noCore: true,
      hits: [].concat(balls(sk, 'head', [[0, 0.02, 0.19, 0.28]]), balls(sk, 'body', [[0, 0.48, 0.35, 0.109]]), balls(body, 'body', [[0, 0.08, -0.26, 0.448], [0, 0.06, -0.54, 0.385], [0.23, 0.02, 0.22, 0.32], [-0.23, 0.02, 0.22, 0.32]]),
        ...legs.map((l) => balls(l.up, 'body', [[0.31, -0.02, -0.01, 0.135]]))),
      orn: { head, back: body, backZ: [-0.6, 0.3], backY: 0.5 },
      animate(a) {
        const rx = -a.wind * 0.15 + (a.stunned ? 0.3 : 0), by = 0.6 + sin(a.walk * 2.8) * 0.02;
        // (its feet stay on the floor as its body is tipped)
        for (const l of legs) { const s = sin(a.walk * 1.4 + l.ph); l.up.rotation.z = 0.5 + max(0, s) * 0.3 * a.mv + cl(l.z * rx * 1.15, -0.4, 0.5); l.hip.rotation.x = s * 0.3 * a.mv; }
        mand[0].rotation.y = 0.12 + sin(a.t * 6) * 0.1 - a.wind * 0.35 + a.atk * 0.42; mand[1].rotation.y = -mand[0].rotation.y;
        body.rotation.x = rx; head.rotation.x = a.wind * 0.3; body.position.y = by;
        head.rotation.y = 0.07 * sin(a.t * 1.3) * (1 - a.wind);
      },
    };
  };

  // ================================================================ 大カマキリ
  // (all of it shut shapes, seen from their front only: it turns see-through, enemies.js setCloak, and its shader stays the same one)
  const MSP0 = [0.5, 0.45, 0.36], MSP1 = [0.2, 0.15, 0.12];
  const mantisGeo = () => gk('mantis', () => {
    const S = SS(), sn = S.smin, sx = S.smax, G0 = {};
    // a colour: how bright, how far gone to dead leaf
    const leaf = (o, k, d) => { o[0] = k * (1 + 0.36 * d); o[1] = k * (1 - 0.06 * d); o[2] = k * (1 - 0.02 * d); };
    // ---- the long fore-body: a stalk with a keel down its back, broad where the arms hang, its edges toothed
    const stalk = (x, y, z) => {
      const ax = abs(x); let d = S.cone(x, y, z, 0, -0.03, -0.01, 0, 0.5, 0.085, 0.085, 0.056); d = sn(d, S.cone(x, y, z, 0, 0.5, 0.085, 0, 0.78, 0.155, 0.056, 0.082), 0.05); d = sn(d, S.cone(x, y, z, 0, 0.8, 0.16, 0, 0.93, 0.215, 0.075, 0.045), 0.04);
      d = sn(d, S.ell(x, y, z, 0, 0.77, 0.135, 0.135, 0.15, 0.06), 0.035); d = sn(d, S.ell(ax, y, z, 0.085, 0.75, 0.19, 0.05, 0.06, 0.05), 0.03);
      const back = 0.0 + 0.17 * y - 0.062; d -= 0.016 * Math.exp(-(x / 0.02) * (x / 0.02)) * ss(0.02, -0.03, z - back) * (0.8 + 0.4 * sin(y * 44));
      const e = 0.055 + 0.075 * bump(y, 0.77, 0.14); d -= 0.014 * bump(ax, e, 0.018) * bump(z, 0.17 * y + 0.0, 0.03); d += 0.012 * bump(y, 0.665, 0.02) * (z < 0.17 * y + 0.03 ? 1 : 0.3);
      return d + 0.006 * (vn(x * 24, y * 24, z * 24) - 0.5);
    };
    { const c = new Clay();
      const i0 = c.sweep(stalk, [[0, 0.0, 0.0], [0, 0.4, 0.07], [0, 0.7, 0.135], [0, 0.9, 0.2]], { nu: 17, nv: 16, c0: 2, c1: 3, up: [0, 0, -1], girth: 0.55, ao: 0.03, col: (o, x, y, z, nx, ny, nz) => { const n = fbm(x * 15, y * 9, z * 15), m = vn(x * 46, y * 46, z * 46), k = 0.84 + 0.7 * (n - 0.5) + 0.2 * (m - 0.5) - 0.22 * bump(y, 0.665, 0.02), ed = max(bump(abs(x), 0.06 + 0.075 * bump(y, 0.77, 0.14), 0.02), Math.exp(-(x / 0.018) * (x / 0.018)) * (nz < 0 ? 1 : 0)); leaf(o, k * (1 + 0.15 * ed), 0.65 * ed + 0.7 * ss(0.52, 0.66, n) + 0.25 * ss(0.15, -0.02, y)); } });
      for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const y = 0.12 + i * 0.063, w = 0.058 + 0.078 * bump(y, 0.77, 0.14); c.spike([s * (w - 0.004), y, 0.17 * y + 0.005], nrm([s, 0.25, -0.12]), 0.02 + 0.014 * (i % 2) + 0.012 * bump(y, 0.77, 0.12), 0.008, { sides: 4, c0: MSP0, c1: MSP1 }); }
      c.hair(i0, 0, 46, 13, (p, n, R) => (n[2] < 0 ? null : [[n[0], -0.3, n[2]], 0.018 + 0.02 * R(), 0.0022, [0.7, 0.6, 0.45], [1.1, 0.9, 0.65]]));
      G0.stalk = c.geo(); }
    // ---- the hind body: the block the legs and wings hang from, a swollen belly of eight rings lapped over each other
    { const c = new Clay(), R0 = (u) => 0.105 + 0.105 * bump(u, 0.52, 0.27) - 0.02 * bump(u, 0.17, 0.05) - 0.075 * ss(0.78, 1, u) - 0.085 * pow(1 - ss(0, 0.075, u), 2);
      const seg = (u) => max(0, (u - 0.16) / 0.84 * 8), sw = (u) => (u > 0.16 ? (seg(u) % 1) : 0.5);
      c.tube([[0, 0.02, 0.15], [0, 0.03, -0.05], [0, -0.03, -0.35], [0, -0.05, -0.68], [0, 0.03, -0.98], [0, 0.12, -1.15]], (u, a) => R0(u) * (0.955 + 0.1 * sw(u)) * (1 + 0.05 * Math.exp(-a * a * 30)), { nu: 34, nv: 16, uvk: 2, warp: (k) => k * (0.75 + 0.25 * k), col: (o, u, a, x, y, z) => { const t = sw(u), n = fbm(x * 9, y * 9, z * 9), up = cos(a), k = 0.86 + 0.6 * (n - 0.5) - 0.34 * ss(0.22, 0.0, t) + 0.12 * ss(0.7, 1, t); leaf(o, k * (0.92 + 0.1 * up), 0.45 * ss(0.75, 1, t) + 0.55 * ss(0.5, 0.65, n) + 0.3 * ss(0.2, -0.6, up)); if (u > 0.16 && bump(abs(a), 1.5, 0.12) > 0.4 && t > 0.4 && t < 0.75) { o[0] *= 0.35; o[1] *= 0.35; o[2] *= 0.35; } } });
      for (const s of [-1, 1]) { c.tube([[s * 0.03, 0.1, -1.1], [s * 0.07, 0.13, -1.2], [s * 0.085, 0.17, -1.29]], (u) => 0.0125 * (1 - 0.6 * u) * (1 + 0.2 * sin(u * 34)), { nu: 7, nv: 5, col: (o, u) => leaf(o, 0.8, 0.6) }); for (let i = 0; i < 2; i++) { const z = 0.1 - i * 0.35; c.tube([[s * 0.02, 0.01, z - 0.01], [s * 0.09, -0.004, z], [s * 0.15, -0.006, z + (i ? -0.01 : 0.008)]], (u) => 0.066 - 0.022 * u - 0.01 * bump(u, 0.62, 0.09), { nu: 5, nv: 8, open0: true, col: (o, u, a, x, y, z1) => leaf(o, (0.8 + 0.4 * (vn(x * 30, y * 30, z1 * 30) - 0.5)) * (1 - 0.4 * bump(u, 0.62, 0.08)), 0.35 * u) }); } }
      G0.belly = c.geo(); }
    // ---- a wing-case: a long leaf laid along the back, the midrib and the veins off it raised, its edge eaten
    for (const s of [-1, 1]) { const c = new Clay();
      c.sheet((u, w) => { const e = pow(sin(PI * pow(0.04 + 0.95 * u, 0.62)), 0.55), nib = 1 - 0.1 * vn(u * 17 + s * 5, w > 0.5 ? 3 : 8, 1) * ss(0.2, 0.5, u) - (s > 0 && w > 0.6 && abs(u - 0.62) < 0.05 ? 0.2 : 0) - (s < 0 && w > 0.6 && abs(u - 0.8) < 0.05 ? 0.24 : 0), q = (w - 0.28) * 0.245 * e * nib, v = 0.0065 * bump(w, 0.28, 0.05) + 0.0035 * pow(0.5 + 0.5 * cos((w * 5.5 + u * 1.2) * TAU), 4);
        return [s * (0.012 + q), 0.012 - 0.035 * u + 0.055 * sin(PI * u) - 1.7 * q * q / 0.2 - max(0, q) * 0.25 + v + 0.004 * s, -1.17 * u]; }, 17, 11, { two: true, th: 0.008, uw: 0.6, ul: 2.6, col: (o, u, w, x, y, z, side) => { const n = fbm(u * 9, w * 3 + s * 7, 2), vein = max(bump(w, 0.28, 0.05), 0.7 * pow(0.5 + 0.5 * cos((w * 5.5 + u * 1.2) * TAU), 4)), rot = max(ss(0.55, 0.68, n), ss(0.86, 1, u) * 0.9, ss(0.08, 0, w) * 0.8, ss(0.92, 1, w) * 0.8), k = (0.86 + 0.5 * (n - 0.5)) * (1 + 0.24 * vein) * (side < 0 ? 0.6 : 1); leaf(o, k * (1 - 0.25 * rot), 0.25 * vein + rot); const spot = bump(u, 0.55, 0.045) * bump(w, 0.62, 0.13); if (spot > 0.3) { o[0] *= 0.35; o[1] *= 0.32; o[2] *= 0.35; } } });
      G0['wing' + s] = c.geo(); }
    // ---- the head: three-cornered, the eyes its upper corners, drawn down to a hard small mouth
    const skull = (x, y, z) => { const ax = abs(x); let d = S.ell(x, y, z, 0, 0.045, 0.0, 0.118, 0.056, 0.062); d = sn(d, S.cone(x, y, z, 0, 0.025, 0.022, 0, -0.115, 0.085, 0.068, 0.029), 0.045); d = sn(d, S.ell(ax, y, z, 0.112, 0.062, 0.004, 0.045, 0.062, 0.045), 0.02); d -= 0.012 * Math.exp(-(x / 0.02) * (x / 0.02)) * ss(0.02, 0.08, y); d += 0.007 * bump(y, -0.03, 0.012) * (z > 0.03 ? 1 : 0); d = S.cut(d, S.ell(ax, y, z, 0.03, 0.03, 0.082, 0.018, 0.022, 0.016), 0.012); return d + 0.004 * (vn(x * 34, y * 34, z * 34) - 0.5); };
    { const c = new Clay();
      c.sweep(skull, [[0, 0.055, -0.005], [0, 0.02, 0.022], [0, -0.1, 0.078]], { nu: 9, nv: 22, c0: 4, c1: 3, up: [0, 0, 1], girth: 0.55, ao: 0.02, aoK: 0.8, col: (o, x, y, z) => { const n = fbm(x * 24, y * 24, z * 24); leaf(o, 0.8 + 0.6 * (n - 0.5), 0.5 * ss(0.0, -0.1, y) + 0.5 * ss(0.52, 0.64, n)); } });
      for (const s of [-1, 1]) {
        c.tube([[s * 0.032, 0.045, 0.058], [s * 0.07, 0.16, 0.15], [s * 0.15, 0.33, 0.2], [s * 0.26, 0.47, 0.14]], (u) => (0.0068 - 0.0048 * u) * (u < 0.1 ? 1.5 : 1) * (1 + 0.18 * sin(u * 90)), { nu: 13, nv: 4, open0: true, col: (o, u) => leaf(o, 0.75 - 0.25 * u, 0.9) });
        c.spike([s * 0.02, -0.112, 0.092], nrm([s * 0.35, -1, 0.35]), 0.062, 0.0155, { sides: 6, segs: 4, bend: [-s * 0.045, 0.0, 0.0], c0: [0.5, 0.36, 0.26], c1: [0.12, 0.09, 0.08] });
        c.tube([[s * 0.028, -0.1, 0.075], [s * 0.05, -0.15, 0.1], [s * 0.043, -0.2, 0.09]], (u) => 0.0068 * (1 + 0.3 * sin(u * 18)), { nu: 6, nv: 4, col: (o) => leaf(o, 0.75, 0.6) });
        c.spike([s * 0.045, 0.1, -0.005], nrm([s * 0.35, 1, -0.2]), 0.04, 0.014, { sides: 5, segs: 2, c0: MSP0, c1: MSP1 }); // (a small horn over each eye)
      }
      G0.head = c.geo(); }
    { const c = new Clay(); for (const s of [-1, 1]) eyeball(c, [s * 0.133, 0.068, 0.012], nrm([s * 0.8, 0.12, 0.62]), 0.056, 0.36, { n: 12, m: 6, sq: [1, 1.4] }); for (const [x, y] of [[0, 0.09], [-0.018, 0.075], [0.018, 0.075]]) eyeball(c, [x, y, 0.052], [0, 0.3, 0.95], 0.0085, 0.5, { n: 6, m: 3 }); G0.eyes = c.geo(); }
    // ---- the arm: a deep, flat upper length with two rows of spines along the edge it shuts on
    { const c = new Clay();
      const i0 = c.tube([[0, 0.03, -0.01], [0, -0.13, 0.02], [0, -0.34, 0.035], [0, -0.52, 0.05]], (u) => 0.036 + 0.026 * bump(u, 0.42, 0.24) - 0.01 * bump(u, 0.1, 0.05) + 0.004 * bump(u, 0.97, 0.05) - 0.03 * ss(0.95, 1.02, u), { nu: 13, nv: 12, flat: 1.55, col: (o, u, a, x, y, z) => { const n = fbm(x * 16, y * 16, z * 16), b = bump((u * 3.2) % 1, 0.5, 0.17); leaf(o, (0.84 + 0.6 * (n - 0.5)) * (1 - 0.22 * b) * (1 - 0.18 * bump(u, 0.1, 0.04)), 0.55 * b + 0.4 * ss(0.5, 0.64, n)); } });
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const u = 0.24 + i * 0.075, y = 0.03 - 0.55 * u, z = 0.02 + 0.03 * u + (0.036 + 0.026 * bump(u, 0.42, 0.24)) * 1.4, l = i % 3 === (s > 0 ? 0 : 1) ? 0.075 : 0.036; c.spike([s * 0.017, y, z], nrm([s * 0.38, -0.25, 1]), l, l * 0.17, { sides: 5, segs: 2, c0: MSP0, c1: MSP1, bend: [0, -0.008, 0] }); }
      G0.fore = c.geo(); }
    // the scythe: thin across, deep, its back smooth, the edge it cuts with toothed like a saw, run out into a hook
    { const c = new Clay(), P = [[0, -0.02, 0], [0, 0.12, 0.012], [0, 0.4, 0.016], [0, 0.6, 0.034], [0, 0.72, 0.09], [0, 0.755, 0.155]], L = line(P), r = (u) => (0.027 - 0.004 * u) * pow(max(0, 1 - pow(u, 5)), 0.8) * (0.35 + 0.65 * ss(-0.02, 0.05, u)) + 0.0045 * bump(u, 0.05, 0.05) + 0.001;
      c.tube(P, (u, a) => r(u) * (1 + 0.3 * pow(max(0, cos(a)), 3)), { nu: 18, nv: 10, flat: 2.0, col: (o, u, a, x, y, z) => { const n = fbm(x * 16, y * 16, z * 16), tip = ss(0.72, 0.95, u); leaf(o, (0.8 + 0.6 * (n - 0.5)) * (1 - 0.68 * tip) * (1 + 0.35 * pow(max(0, cos(a)), 6)), 0.45 * ss(0.5, 0.64, n) + 0.4 * tip); } });
      for (let i = 0; i < 13; i++) { const u = 0.1 + i * 0.052, [p] = L.at(u), l = 0.026 + 0.024 * (i % 2) + 0.018 * bump(u, 0.55, 0.2); c.spike([0, p[1], p[2] + r(u) * 2.35], nrm([0, 0.42, 1]), l, l * 0.26, { sides: 4, segs: 2, flat: 0.6, c0: MSP0, c1: MSP1, bend: [0, 0.006, 0] }); }
      G0.scythe = c.geo(); }
    // ---- a walking leg, whole: thin, long, bent high at the knee, set wide; its foot flat on the floor
    [[[0, 0, 0], [0.05, -0.015, 0.02], [0.27, 0.13, 0.15], [0.43, 0.2, 0.26], [0.57, -0.3, 0.38], [0.71, -0.86, 0.49], [0.735, -0.955, 0.51], [0.79, -0.985, 0.57], [0.86, -0.99, 0.64]], [[0, 0, 0], [0.05, -0.015, -0.03], [0.27, 0.17, -0.16], [0.44, 0.26, -0.27], [0.56, -0.28, -0.5], [0.67, -0.85, -0.71], [0.69, -0.955, -0.745], [0.74, -0.985, -0.82], [0.8, -0.99, -0.9]]].forEach((P, i) => {
      const c = new Clay(), tone = (o, u, x, y, z, b) => { const n = fbm(x * 13, y * 13, z * 13); leaf(o, (0.84 + 0.6 * (n - 0.5)) * (1 - 0.3 * b), 0.6 * b + 0.4 * ss(0.5, 0.62, n)); };
      c.tube(P.slice(0, 4), (u) => 0.03 + 0.012 * bump(u, 0.32, 0.18) - 0.012 * ss(0.3, 0.9, u) + 0.009 * bump(u, 0.97, 0.06) - 0.016 * ss(0.95, 1.02, u), { nu: 12, nv: 7, col: (o, u, a, x, y, z) => tone(o, u, x, y, z, bump((u * 3) % 1, 0.75, 0.16)) });
      const i1 = c.tube(P.slice(3, 7), (u) => 0.0225 - 0.0095 * u + 0.005 * bump(u, 0.03, 0.05) + 0.004 * bump(u, 1, 0.06), { nu: 14, nv: 6, col: (o, u, a, x, y, z) => tone(o, u, x, y, z, bump((u * 4) % 1, 0.7, 0.17)) });
      c.tube(P.slice(6), (u) => 0.0125 * (0.75 + 0.35 * abs(cos(u * PI * 4))), { nu: 8, nv: 5, col: (o, u) => leaf(o, 0.6, 0.6) });
      c.hair(i1, 0, 34, 91 + i, (p, n, R) => [[n[0] * 0.8, -0.6, n[2] * 0.8], 0.018 + 0.026 * R(), 0.0026, MSP0, MSP1]);
      const e = P[8], w = nrm([e[0] - P[7][0], 0, e[2] - P[7][2]]), q = crs([0, 1, 0], w); for (const s of [-1, 1]) c.spike(add3(e, w, -0.006), nrm(add3(add3([0, 0.15, 0], w, 1), q, s * 0.5)), 0.055, 0.0075, { sides: 4, segs: 3, bend: [0, -0.035, 0], c0: MSP0, c1: MSP1 });
      G0['leg' + i] = c.geo();
    });
    return G0;
  });
  PLAN.mantis = function (root, M, def) {
    const g = shapes(mantisGeo); dress(M, 'fb_shell', { lum: 1.75, lift: 1.4, rim: 1.4, skin: { roughness: 0.54 }, sec: { roughness: 0.3 }, eye: 1.2 });
    const abd = joint(root, 0, 1.0, 0); put(abd, g.belly, M.skin); const fans = [];
    for (const s of [-1, 1]) { const w = joint(abd, s * 0.02, 0.2, -0.06); put(w, g['wing' + s], M.skin); fans.push({ w, s }); }
    const thorax = joint(abd, 0, 0.05, 0.05); put(thorax, g.stalk, M.skin);
    const head = joint(thorax, 0, 0.98, 0.25); put(head, g.head, M.skin); eyes(head, g.eyes, M, 0.005, 0.35, 0.03);
    const arms = [], legs = [];
    for (const s of [-1, 1]) { const sh = joint(thorax, s * 0.12, 0.75, 0.2), el = joint(sh, 0, -0.52, 0.05); put(sh, g.fore, M.skin); put(el, g.scythe, M.skin); arms.push({ sh, el }); }
    for (let i = 0; i < 2; i++) for (const s of [-1, 1]) { const hip = joint(abd, s * 0.12, 0, 0.1 - i * 0.35); put(hip, g['leg' + i], M.skin).scale.x = s; legs.push({ hip, ph: i * PI + (s > 0 ? PI / 2 : 0), s }); }
    mark(root, M, def.variant, 'mantis', {
      stalk: [g.stalk, null, (p, n) => ss(0.1, 0.7, -n[2])], belly: [g.belly, (p) => ss(-0.85, -1.15, p[2]) * 0.8, (p, n) => ss(0.2, 0.8, n[1]) * 0.8], wingL: [g['wing-1'], (p) => ss(-0.75, -1.15, p[2]), (p, n) => ss(0.2, 0.8, n[1]) * 0.7], wingR: [g.wing1, (p) => ss(-0.75, -1.15, p[2]), (p, n) => ss(0.2, 0.8, n[1]) * 0.7],
      head: [g.head, null, (p, n) => ss(0.2, 0.7, n[1]) * 0.6], fore: [g.fore, null, null], scythe: [g.scythe, (p) => ss(0.25, 0.7, p[1]), null], leg0: [g.leg0, (p) => ss(-0.35, -0.95, p[1]), null], leg1: [g.leg1, (p) => ss(-0.35, -0.95, p[1]), null],
    }, {
      stalk: [thorax, { g: g.stalk, k: 0.62, n: 0.8, w: (p, n) => ss(0.3, 0.75, -n[2]), line: [[0.005, 0.86, 0.12], [0, 0.08, -0.07]], rib: 0.15, ribs: 6 }],
      wing: [fans[1].w, { g: g.wing1, k: 0.95, n: 0.55, w: (p, n) => ss(0.4, 0.8, n[1]) * ss(-0.05, -0.2, p[2]) * ss(-1.05, -0.9, p[2]), line: [[0.05, 0.05, -0.18], [0.07, 0.03, -1.0]], only: ['elder', 'fire', 'frost', 'venom', 'storm', 'tide', 'shadow', 'crystal', 'abyss'] }],
      wing2: [fans[0].w, { g: g['wing-1'], k: 0.95, n: 0.55, w: (p, n) => ss(0.4, 0.8, n[1]) * ss(-0.1, -0.25, p[2]) * ss(-1.05, -0.9, p[2]), line: [[-0.05, 0.05, -0.25], [-0.07, 0.03, -0.9]], only: ['fire', 'frost', 'venom', 'shadow', 'crystal', 'abyss'] }],
      belly: [abd, { g: g.belly, k: 0.9, n: 0.6, w: (p, n) => ss(0.4, 0.8, abs(n[0])) * ss(-0.2, -0.3, p[2]) * ss(-1, -0.8, p[2]), line: [[0, 0.17, -0.3], [0, 0.12, -0.9]], rib: 0.34, ribs: 5, only: ['bone', 'tide', 'venom'] }],
      head: [head, { g: g.head, k: 0.36, n: 0.4, w: (p, n) => ss(0.5, 0.85, n[1]), line: [[0, 0.1, 0.03], [0, 0.09, -0.05]], rib: 0.06, ribs: 1, horns: [-1, 1].map((s) => [[s * 0.05, 0.09, -0.01], [s * 0.45, 0.8, -0.45], 0.24, 0.0215, [-s * 0.03, 0.05, -0.12]]), only: ['elder', 'abyss', 'bone', 'frost', 'crystal'] }],
    });
    return {
      J: { abd, thorax, head, arms, legs }, h: 2.4, r: 0.55, refold: arms, noCore: true,
      hits: [].concat(balls(head, 'head', [[0, 0.02, 0.01, 0.18]]), balls(thorax, 'body', [[0, 0.15, 0.02, 0.148, true], [0, 0.68, 0.13, 0.148]]), balls(abd, 'body', [[0, 0, -0.1, 0.161], [0, -0.03, -0.46, 0.25], [0, 0.02, -0.9, 0.165]]),
        ...arms.map((q) => balls(q.sh, 'body', [[0, -0.26, 0.03, 0.12]]).concat(balls(q.el, 'body', [[0, 0.33, 0.04, 0.11]]))), ...legs.slice(0, 2).map((q) => balls(q.hip, 'body', [[0.24, 0.08, 0.13, 0.095]], q.s))),
      orn: { head, back: abd, backZ: [-0.6, -0.3], backY: 0.2 },
      animate(a) {
        for (const l of legs) { const s = sin(a.walk * 1.5 + l.ph); l.hip.rotation.x = s * 0.3 * a.mv; l.hip.rotation.z = l.s * max(0, cos(a.walk * 1.5 + l.ph)) * 0.2 * a.mv; }
        // (the scythes shut against its arms, held before its breast; opened as they are raised. The numbers at the blow are those foemotion.js adds to)
        const br = sin(a.t * 1.9) * 0.05;
        arms.forEach((ar, i) => { ar.sh.rotation.x = -0.98 + br * (i ? 1 : -1) - a.wind * 1.14 + a.atk * 2.48; ar.sh.rotation.z = (i ? 1 : -1) * 0.1 * (1 - a.wind); ar.el.rotation.z = (i ? -1 : 1) * 0.3 * max(0, 1 - a.wind - a.atk); ar.el.rotation.x = -5.9 - br + a.wind * 1.37 + a.atk * 4.67; });
        thorax.rotation.x = -0.1 - a.wind * 0.2 + a.atk * 0.5 - a.flinch * 0.3; thorax.rotation.z = 0.03 * sin(a.t * 1.1);
        head.rotation.z = sin(a.t * 2.5) * 0.25; head.rotation.y = sin(a.t * 1.1) * 0.2;
        abd.position.y = 1.0 + sin(a.walk * 3) * 0.03 * a.mv;
        // (its wing-cases thrown open as it threatens)
        const o = c01(a.wind * 1.2 + a.atk * 0.7); for (const f of fans) { f.w.rotation.y = -f.s * (0.02 + 0.62 * o); f.w.rotation.x = 0.42 * o + 0.03 * sin(a.t * 24) * o; f.w.rotation.z = f.s * 0.35 * o; }
      },
    };
  };

  // ================================================================ 大ミミズ
  // One skin from the lip to the tail, carved lying straight, and bent every frame along where its head and its nine lengths are
  // (enemies.js animateWorm, foemotion.js, foemoves_e.js move those). What grows on it is bent with it
  const WZ = [0.62, 0.24, -0.15, -0.55, -1.1, -1.65, -2.2, -2.75, -3.3, -3.85, -4.4, -4.95, -5.5], WR0 = 0.56, WR1 = -5.4, WN = 118; // (where the nodes are as it lies straight: three in the head, nine lengths, the tail)
  class WormRig {
    constructor(root, head, mouth, segs) {
      this.root = root; this.head = head; this.mouth = mouth; this.segs = segs; this.sk = []; this.key = NaN; const n = WZ.length;
      this.P = new Float32Array(n * 3); this.U = new Float32Array(n * 3); this.X = new Float32Array(n); this.Y = new Float32Array(n); this.O = new Float32Array(n); this.F = new Float32Array(WN * 12); // (a ring: its middle, side, up, forward)
      this.at = []; for (let i = 0; i < WN; i++) { const z = lerp(WR0, WR1, i / (WN - 1)); let j = 0; while (j < n - 2 && z < WZ[j + 1]) j++; this.at.push([j, (z - WZ[j]) / (WZ[j + 1] - WZ[j]), ss(0.22, 0.5, z)]); }
    }
    frames() {
      const { P, U, X, Y, O, F, head, mouth, segs } = this, n = WZ.length; let key = mouth.scale.x * 91 + mouth.scale.y * 57 + mouth.position.z * 31 + head.rotation.x * 13.7 + head.rotation.y * 17.3 + head.rotation.z * 23.9 + head.position.x * 3.1 + head.position.y * 5.3 + head.position.z * 7.9;
      segs.forEach((s, i) => { key += (s.position.x * 1.7 + s.position.y * 2.9 + s.position.z * 4.3 + s.scale.x * 6.1 + s.scale.y * 3.7 + s.rotation.z * 1.3) * (i * 0.37 + 1); }); if (key === this.key) return false; this.key = key;
      head.updateMatrix(); const e = head.matrix.elements, dz = mouth.position.z - 0.45;
      for (let i = 0; i < 3; i++) { const z = WZ[i] + (i ? 0 : dz); P[i * 3] = e[8] * z + e[12]; P[i * 3 + 1] = e[9] * z + e[13]; P[i * 3 + 2] = e[10] * z + e[14]; const k = i < 2 ? 1 : 0.5; U[i * 3] = e[4] * k; U[i * 3 + 1] = e[5] * k + 1 - k; U[i * 3 + 2] = e[6] * k; X[i] = Y[i] = 1; O[i] = 0; }
      for (let i = 0; i < 9; i++) { const s = segs[i], j = i + 3; P[j * 3] = s.position.x; P[j * 3 + 1] = s.position.y; P[j * 3 + 2] = s.position.z; U[j * 3] = 0; U[j * 3 + 1] = 1; U[j * 3 + 2] = 0; X[j] = s.scale.x; Y[j] = s.scale.y; O[j] = s.rotation.z; }
      { const a = (n - 2) * 3, b = a - 3, c = a + 3; let x = P[a] - P[b], y = (P[a + 1] - P[b + 1]) * 0.5, z = P[a + 2] - P[b + 2]; const l = hypot(x, y, z); if (l < 0.05) { x = 0; y = 0; z = -1; } const k = 0.5 / max(l, 0.05); P[c] = P[a] + x * k; P[c + 1] = max(P[a + 1] + y * k, 0.06); P[c + 2] = P[a + 2] + z * k; U[c + 1] = 1; X[n - 1] = X[n - 2]; Y[n - 1] = Y[n - 2]; O[n - 1] = O[n - 2]; }
      const mx = mouth.scale.x, my = mouth.scale.y; let px = 0, py = 1, pz = 0, tx = 0, ty = 0, tz = 1;
      for (let i = 0; i < WN; i++) {
        const [j, t, mo] = this.at[i], p0 = max(0, j - 1) * 3, p1 = j * 3, p2 = (j + 1) * 3, p3 = min(n - 1, j + 2) * 3, t2 = t * t, t3 = t2 * t, o = i * 12;
        const w0 = (-t + 2 * t2 - t3) / 2, w1 = (2 - 5 * t2 + 3 * t3) / 2, w2 = (t + 4 * t2 - 3 * t3) / 2, w3 = (t3 - t2) / 2, d0 = (-1 + 4 * t - 3 * t2) / 2, d1 = (-10 * t + 9 * t2) / 2, d2 = (1 + 8 * t - 9 * t2) / 2, d3 = (3 * t2 - 2 * t) / 2;
        for (let c = 0; c < 3; c++) F[o + c] = P[p0 + c] * w0 + P[p1 + c] * w1 + P[p2 + c] * w2 + P[p3 + c] * w3;
        let fx = -(P[p0] * d0 + P[p1] * d1 + P[p2] * d2 + P[p3] * d3), fy = -(P[p0 + 1] * d0 + P[p1 + 1] * d1 + P[p2 + 1] * d2 + P[p3 + 1] * d3), fz = -(P[p0 + 2] * d0 + P[p1 + 2] * d1 + P[p2 + 2] * d2 + P[p3 + 2] * d3), l = sqrt(fx * fx + fy * fy + fz * fz);
        if (l > 0.03) { tx = fx / l; ty = fy / l; tz = fz / l; } fx = tx; fy = ty; fz = tz;
        let ux = U[p1] + (U[p2] - U[p1]) * t, uy = U[p1 + 1] + (U[p2 + 1] - U[p1 + 1]) * t, uz = U[p1 + 2] + (U[p2 + 2] - U[p1 + 2]) * t; l = ux * fx + uy * fy + uz * fz; ux -= fx * l; uy -= fy * l; uz -= fz * l; l = sqrt(ux * ux + uy * uy + uz * uz);
        const k = i ? ss(0.5, 0.15, l) : 0; if (k > 0) { const q = 1 / (l || 1); ux = ux * q * (1 - k) + px * k; uy = uy * q * (1 - k) + py * k; uz = uz * q * (1 - k) + pz * k; l = ux * fx + uy * fy + uz * fz; ux -= fx * l; uy -= fy * l; uz -= fz * l; l = sqrt(ux * ux + uy * uy + uz * uz) || 1; } ux /= l; uy /= l; uz /= l; px = ux; py = uy; pz = uz;
        let sx = uy * fz - uz * fy, sy = uz * fx - ux * fz, sz = ux * fy - uy * fx; const r = O[j] + (O[j + 1] - O[j]) * t, cr = cos(r), sr = sin(r), X0 = (X[j] + (X[j + 1] - X[j]) * t) * (1 + (mx - 1) * mo), Y0 = (Y[j] + (Y[j + 1] - Y[j]) * t) * (1 + (my - 1) * mo);
        const ax = sx * cr + ux * sr, ay = sy * cr + uy * sr, az = sz * cr + uz * sr, bx = ux * cr - sx * sr, by = uy * cr - sy * sr, bz = uz * cr - sz * sr;
        F[o + 3] = ax * X0; F[o + 4] = ay * X0; F[o + 5] = az * X0; F[o + 6] = bx * Y0; F[o + 7] = by * Y0; F[o + 8] = bz * Y0; F[o + 9] = fx; F[o + 10] = fy; F[o + 11] = fz;
      }
      return true;
    }
    draw() { const g = this.root.parent; if (g && !g.visible && this.key === this.key) return; if (!this.frames()) return; for (const s of this.sk) s.bend(this.F); }
    add(rest, m) { const s = new WormSkin(rest, m, this); this.sk.push(s); this.root.add(s); this.key = NaN; return s; }
  }
  class WormSkin extends THREE.Mesh {
    constructor(rest, mat, rig) {
      const u = rest.userData, n = rest.attributes.position.count, g = new THREE.BufferGeometry();
      if (!u.ring) { const P = rest.attributes.position.array, R = (u.ring = new Uint16Array(n)), Z = (u.dz = new Float32Array(n)); for (let i = 0; i < n; i++) { const k = cl(Math.round((P[i * 3 + 2] - WR0) / (WR1 - WR0) * (WN - 1)), 0, WN - 1); R[i] = k * 12; Z[i] = P[i * 3 + 2] - lerp(WR0, WR1, k / (WN - 1)); } }
      for (const k of ['position', 'normal']) { const a = new THREE.BufferAttribute(new Float32Array(n * 3), 3); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
      g.setAttribute('uv', rest.attributes.uv); g.setAttribute('color', rest.attributes.color); g.setIndex(rest.index); g.boundingSphere = new THREE.Sphere(v3(0, 0.6, 0), 6.6); super(g, mat); this.rest = rest; this.rig = rig; this.castShadow = true;
    }
    updateMatrixWorld(force) { this.rig.draw(); super.updateMatrixWorld(force); }
    bend(F) {
      const P0 = this.rest.attributes.position.array, N0 = this.rest.attributes.normal.array, R = this.rest.userData.ring, Z = this.rest.userData.dz, P = this.geometry.attributes.position.array, N = this.geometry.attributes.normal.array;
      for (let i = 0, j = 0; i < R.length; i++, j += 3) { const o = R[i], x = P0[j], y = P0[j + 1], z = Z[i], a = N0[j], b = N0[j + 1], c = N0[j + 2]; P[j] = F[o] + F[o + 3] * x + F[o + 6] * y + F[o + 9] * z; P[j + 1] = F[o + 1] + F[o + 4] * x + F[o + 7] * y + F[o + 10] * z; P[j + 2] = F[o + 2] + F[o + 5] * x + F[o + 8] * y + F[o + 11] * z; N[j] = F[o + 3] * a + F[o + 6] * b + F[o + 9] * c; N[j + 1] = F[o + 4] * a + F[o + 7] * b + F[o + 10] * c; N[j + 2] = F[o + 5] * a + F[o + 8] * b + F[o + 11] * c; }
      this.geometry.attributes.position.needsUpdate = true; this.geometry.attributes.normal.needsUpdate = true;
    }
  }
  const wormGeo = () => gk('worm', () => {
    const G0 = {}, len = WR0 - WR1;
    // its rings: where each begins, none as broad as the next; and the pale, smooth saddle a third of the way down
    const RG = [0]; { let z = 0, i = 0; while (z < len) { z += (0.115 + 0.15 * hsh(i, 3, 1)) * (1 - 0.35 * ss(3.2, 5.6, z)); RG.push(z); i++; } }
    const ringAt = (d) => { let i = 0; while (i < RG.length - 2 && RG[i + 1] < d) i++; return [i, (d - RG[i]) / (RG[i + 1] - RG[i])]; };
    const saddle = (d) => ss(1.42, 1.56, d) * ss(2.32, 2.16, d), base = (d) => { const z = WR0 - d; return z > -0.55 ? lerp(0.405, 0.535, ss(0.56, 0.12, z)) - 0.02 * ss(-0.1, -0.55, z) : 0.515 - (-z - 0.55) * 0.0636; };
    const rad = (u, a) => { const d = u * len, [i, t] = ringAt(d), s = saddle(d), big = 0.6 + 0.8 * hsh(i, 8, 2), end = pow(max(0, 1 - pow(ss(4.7, 5.98, d), 1.6)), 0.6);
      return max(0.02, (base(d) * (1 + 0.075 * s) + (1 - s * 0.85) * (0.03 * big * (sqrt(max(0, 1 - pow(2 * t - 1, 4))) - 0.7)) + 0.016 * (vn(cos(a) * 2.4 + 5, sin(a) * 2.4, d * 3.1) - 0.5) + 0.02 * (vn(cos(a) * 1.1, sin(a) * 1.1 + 3, d * 0.9) - 0.5)) * end); };
    { const c = new Clay();
      c.tube([[0, 0, WR0], [0, 0, WR1]], rad, { straight: true, nu: WN - 1, nv: 23, flat: 0.93, open0: true, uvk: 0.75, up: [0, 1, 0], col: (o, u, a, x, y, z, nx, ny, nz) => {
        const d = u * len, [i, t] = ringAt(d), s = saddle(d), up = cos(a), n = fbm(x * 5, y * 5, z * 3), m = vn(x * 19, y * 19, z * 19), gr = (1 - s * 0.7) * (1 - ss(0.0, 0.2, t) * ss(1, 0.84, t));
        let k = (0.95 + 0.6 * (n - 0.5) + 0.16 * (m - 0.5)) * (1 - 0.55 * gr) * (0.93 + 0.14 * hsh(i, 4, 4)); const bel = ss(0.1, -0.75, up), soil = ss(0.5, 0.66, vn(x * 4 + 7, y * 4, z * 2.3) + 0.25 * (m - 0.5)) * (1 - 0.6 * s), v = ss(0.05, 0, abs(vn(x * 6, y * 6, z * 2.2) - 0.5)) * 0.18;
        o[0] = k * (0.9 + 0.36 * bel + 0.32 * s) * (1 - v * 0.6); o[1] = k * (0.9 + 0.4 * bel + 0.34 * s) * (1 - v); o[2] = k * (0.86 + 0.38 * bel + 0.28 * s) * (1 - v * 0.6);
        const lip = ss(0.14, 0, d); o[0] = lerp(o[0], 1.2, lip * 0.7); o[1] = lerp(o[1], 0.72, lip * 0.7); o[2] = lerp(o[2], 0.68, lip * 0.7); const dd = max(0, 1.02 - 0.3 * up); o[0] = lerp(o[0], 0.5 * (0.7 + 0.6 * m), soil * 0.8 * dd); o[1] = lerp(o[1], 0.42 * (0.7 + 0.6 * m), soil * 0.8 * dd); o[2] = lerp(o[2], 0.33 * (0.7 + 0.6 * m), soil * 0.8 * dd);
      } });
      // the bristles it grips the earth with: two rows down each flank, one pair to a ring
      for (let i = 1; i < RG.length - 2; i++) { const d = (RG[i] + RG[i + 1]) / 2; if (saddle(d) > 0.5) continue; for (const s of [-1, 1]) for (const a0 of [1.75, 2.35]) { const a = s * (a0 + 0.12 * (hsh(i, s + 3, 5) - 0.5)), r = rad(d / len, a), n = [sin(a), cos(a), 0], p = [n[0] * r, n[1] * r * 0.93, WR0 - d]; c.spike(add3(p, n, -0.01), nrm([n[0], n[1] - 0.15, -0.75]), 0.085 + 0.05 * hsh(i, 6, s + 2), 0.0095, { sides: 3, segs: 2, bend: [0, -0.015, -0.01], c0: [0.4, 0.32, 0.26], c1: [0.16, 0.12, 0.1] }); } }
      G0.skin = c.geo(); }
    // ---- the mouth: the lip turned in, in lobes, and a sleeve of raw flesh going back into the dark; row within row of teeth leaning in
    { const c = new Clay(), PR = [[0.4, 0.105], [0.392, 0.155], [0.355, 0.185], [0.31, 0.15], [0.275, 0.07], [0.245, -0.04], [0.2, -0.16], [0.155, -0.3], [0.1, -0.45], [0.002, -0.5]], n = 44, f = c.count;
      const at = (i, a) => { const q = PR[i], lobe = cos(a * 7 + 0.6 * sin(a * 2)), fold = cos(a * 22 + i * 0.35), w = i < 5 ? 1 : 0.5; return [q[0] + (i > 1 ? 0.022 : 0.006) * lobe * (i < 5 ? 1 : 0) + 0.009 * fold * w * (i > 0 ? 1 : 0), q[1] + (i > 0 && i < 4 ? 0.03 * lobe : 0)]; };
      for (let i = 0; i < PR.length; i++) for (let j = 0; j <= n; j++) {
        const a = j / n * TAU, [r, z] = at(i, a), [ra, za] = at(max(0, i - 1), a), [rb, zb] = at(min(PR.length - 1, i + 1), a), dr = rb - ra, dz = zb - za, l = hypot(dr, dz) || 1, fold = cos(a * 22 + i * 0.35), rr = -dz / l, zz = dr / l, sg = -1;
        const da = 0.04, [r1] = at(i, a + da), [r2] = at(i, a - da), sl = (r1 - r2) / (2 * da * max(r, 0.05)), nx = sg * rr * cos(a) + sl * sin(a) * sg * rr, ny = sg * rr * sin(a) - sl * cos(a) * sg * rr, nz = sg * zz, L = hypot(nx, ny, nz) || 1;
        const deep = ss(3, 7.5, i), k = (0.8 + 0.22 * fold) * (1 - 0.88 * deep), wet = [lerp(0.5, 0.4, ss(1, 4, i)), lerp(0.29, 0.115, ss(0, 4, i)), lerp(0.25, 0.105, ss(0, 4, i))]; c.vert(r * cos(a), r * sin(a) * 0.95, z, nx / L, ny / L, nz / L, wet[0] * k, wet[1] * k, wet[2] * k, j / n * 4, i * 0.12);
      }
      c.skin(f, PR.length, n + 1);
      [[3.1, 21, 0.115, 0.019], [4.2, 18, 0.125, 0.018], [5.2, 14, 0.1, 0.015], [6.2, 11, 0.075, 0.012], [7.1, 8, 0.055, 0.01]].forEach(([i, m, l, r], k) => { for (let j = 0; j < m; j++) { const a = (j + k * 0.5 + 0.35 * (hsh(j, k, 3) - 0.5)) / m * TAU, i0 = floor(i), [ra, za] = at(i0, a), [rb, zb] = at(i0 + 1, a), t = i - i0, R = lerp(ra, rb, t) + 0.006, z = lerp(za, zb, t), L = l * (0.65 + 0.6 * hsh(j, k, 7)), C = cos(a), Sn = sin(a) * 0.95, g = 0.75 + 0.35 * hsh(j, k, 9); if (hsh(j, k, 12) < 0.07) continue;
        c.spike([C * R, Sn * R, z], nrm([-C * 0.55, -Sn * 0.55, 0.85]), L, r, { sides: 5, segs: 3, bend: [-C * L * 0.5, -Sn * L * 0.5, -L * 0.15], c0: [0.42 * g, 0.28 * g, 0.18 * g], c1: [0.86 * g, 0.8 * g, 0.64 * g], rad: (u) => (1 - u) * (1 + 0.25 * u) }); } });
      G0.maw = c.geo(); }
    // ---- one of its four jaws: a black hook out of the lip, worn pale along its inner edge (the mouth's middle lies along -y from it)
    { const c = new Clay(), P = [[0, 0.01, -0.12], [0, 0.055, 0.04], [0, 0.085, 0.2], [0, 0.045, 0.36], [0, -0.07, 0.455]]; c.tube(P, (u, a) => (0.062 * pow(1 - u, 0.62) + 0.003) * (1 + 0.16 * cos(a * 2)), { nu: 12, nv: 9, up: [0, 1, 0], flat: 1.25, col: (o, u, a, x, y, z) => { const k = 0.13 + 0.09 * vn(x * 30, y * 30, z * 30) + 0.05 * sin(u * 40) * (1 - u), e = ss(0.3, 0.9, -cos(a)) * ss(0.25, 0.6, u); o[0] = lerp(k * 1.25, 0.5, e * 0.7); o[1] = lerp(k, 0.4, e * 0.7); o[2] = lerp(k * 0.85, 0.28, e * 0.7); } });
      const L = line(P); for (const [u, l] of [[0.42, 0.05], [0.56, 0.06], [0.7, 0.045]]) { const [p] = L.at(u); c.spike(add3(p, [0, -1, 0], 0.03), nrm([0, -1, 0.35]), l, 0.017, { sides: 5, segs: 2, c0: [0.2, 0.15, 0.12], c1: [0.5, 0.42, 0.3] }); } G0.hook = c.geo(); }
    { const c = new Clay(); for (const [a, r] of [[0.62, 0.026], [-0.62, 0.026], [0.95, 0.018], [-0.95, 0.018], [0.36, 0.015], [-0.36, 0.015]]) { const q = [sin(a), cos(a) * 0.95, 0.35]; eyeball(c, [sin(a) * 0.452, cos(a) * 0.452 * 0.95, 0.4], nrm(q), r, 0.5, { n: 8, m: 4 }); } G0.eyes = c.geo(); }
    return G0;
  });
  PLAN.worm = function (root, M, def) {
    const g = shapes(wormGeo); dress(M, 'fb_wet', { lum: 1.4, lift: 1.3, rim: 0.5, skin: { roughness: 0.86 }, sec: { roughness: 0.42 }, eye: 1.4 }); { const t = tex('fb_wet'); if (t) { M.sec.normalMap = t.normalMap; M.sec.roughnessMap = t.orm; M.sec.needsUpdate = true; } }
    const head = joint(root, 0, 0.8, 0), mouth = joint(head, 0, 0, 0.45), segs = [], hooks = [];
    put(mouth, g.maw, M.sec); eyes(head, g.eyes, M, 0.012, 0.1, 0.03);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, j = joint(mouth, cos(a) * 0.375, sin(a) * 0.36, 0.09); j.rotation.z = a - PI / 2; const k = joint(j, 0, 0, 0); put(k, g.hook, M.sec); hooks.push(k); }
    for (let i = 0; i < 9; i++) { const s = new THREE.Group(); s.position.set(0, 0.8 - (i + 1) * 0.06, -(i + 1) * 0.55); root.add(s); segs.push(s); }
    const rig = new WormRig(root, head, mouth, segs); rig.add(g.skin, M.skin);
    mark(root, M, def.variant, 'worm', { skin: [g.skin, (p) => max(ss(-4.3, -5.3, p[2]), 0.7 * ss(0.25, 0.5, p[2])), (p, n) => ss(0.1, 0.7, n[1])] }, {
      skin: [null, { rig, g: g.skin, k: 1.35, n: 2.3, w: (p, n) => ss(0.25, 0.75, n[1]) * ss(0.35, 0.1, p[2]) * ss(-4.2, -2.8, p[2]), line: [[0.05, 0.5, 0.1], [0.1, 0.4, -3.4]], rib: 0.62, ribs: 9, horns: [[0.42, 0.5], [-0.42, 0.5], [0.95, 0.36], [-0.95, 0.36], [1.5, 0.24], [-1.5, 0.24]].map(([a, l]) => [[sin(a) * 0.48, cos(a) * 0.45, 0.14], [sin(a) * 0.75, cos(a) * 0.75, 0.55], l, l * 0.14, [-sin(a) * l * 0.35, -cos(a) * l * 0.35, l * 0.25]]) }],
    });
    return {
      J: { head, mouth, segs }, h: 2.2, r: 0.6, worm: true, sheets: rig.sk, rig,
      hits: [{ n: head, r: 0.5, part: 'head' }].concat(...segs.map((s, i) => balls(s, 'body', [i < 8 ? [0, 0, 0, [0.435, 0.42, 0.4, 0.365, 0.34, 0.315, 0.29, 0.265][i]] : [0, 0, -0.1, 0.17]]))),
      orn: { head, back: head, backZ: [-0.2, -0.2], backY: 0.45 },
      animate(a) {
        mouth.scale.setScalar(1 + a.atk * 0.4 + a.wind * 0.2 + sin(a.t * 5) * 0.05);
        // (its jaws work as it breathes; flung wide, and shut on what it has)
        hooks.forEach((h, i) => { h.rotation.x = 0.04 + 0.13 * sin(a.t * 2.6 + (i % 2) * 1.7) - 0.75 * a.wind - 0.95 * sin(PI * c01(a.atk)); });
      },
    };
  };

  // ================================================================ what marks a variant
  // grown out of the body's own surface, one shape for each place of each kind of body and variant, made at its first and shared.
  // 古き: horns, moss, old scars / 炎獄の: the hide split down its back, coals in the cracks / 氷結の: rime and ice, its ends white / 猛毒の: boils and
  // thorns / 雷鳴の: a burn branched like lightning / 水禍の: weed, barnacles, wet / 影の: its outline coming apart in strands / 骨の: ribs outside
  // the skin / 水晶の: crystal broken through it / 深淵の: black thorns, veins of a dark red
  // the ground they grow from: a carved thing's own skin, without its hair
  function ground(g) {
    const u = g.userData; if (u.gr) return u.gr; const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, ni = u.ni || I.length, nv = u.nv || P.length / 3, S = []; let s = 0;
    for (let t = 0; t < ni; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x = crs([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]); s += hypot(x[0], x[1], x[2]); S.push(s); }
    return (u.gr = { P, N, I, nv, S, s });
  }
  // a place brought onto it, and which way is out there
  function stick(R, p) {
    const { P, N, nv } = R, bi = [0, 0, 0, 0], bd = [1e9, 1e9, 1e9, 1e9];
    for (let i = 0; i < nv; i++) { const x = P[i * 3] - p[0], y = P[i * 3 + 1] - p[1], z = P[i * 3 + 2] - p[2], d = x * x + y * y + z * z; if (d < bd[3]) { let j = 3; while (j > 0 && d < bd[j - 1]) { bd[j] = bd[j - 1]; bi[j] = bi[j - 1]; j--; } bd[j] = d; bi[j] = i; } }
    let n = [0, 0, 0], w = 0, o = 0; for (let j = 0; j < 4; j++) { const k = 1 / (bd[j] + 1e-6), i = bi[j] * 3; w += k; n = [n[0] + N[i] * k, n[1] + N[i + 1] * k, n[2] + N[i + 2] * k]; o += k * ((p[0] - P[i]) * N[i] + (p[1] - P[i + 1]) * N[i + 1] + (p[2] - P[i + 2]) * N[i + 2]); }
    n = nrm(n); return [add3(p, n, -o / w), n];
  }
  // n places on it where w(p, n) lets them be, no two nearer than apart
  function spots(R, n, seed, w, apart) {
    const D0 = dice(seed), out = [], { P, N, I, S, s } = R;
    for (let q = 0; q < n * 40 && out.length < n; q++) {
      const h = D0() * s; let lo = 0, hi = S.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (S[m] < h) lo = m + 1; else hi = m; }
      let u = D0(), v = D0(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const k = 1 - u - v, t = lo * 3, g = (Q, j) => Q[I[t] * 3 + j] * k + Q[I[t + 1] * 3 + j] * u + Q[I[t + 2] * 3 + j] * v, p = [g(P, 0), g(P, 1), g(P, 2)], nn = nrm([g(N, 0), g(N, 1), g(N, 2)]);
      if (D0() > w(p, nn) || out.some((o) => hypot(o[0][0] - p[0], o[0][1] - p[1], o[0][2] - p[2]) < apart)) continue; out.push([p, nn]);
    }
    return out;
  }
  // a way walked over it: from p along d, len far, turning by the dice
  function walk(R, p, d, len, step, turn, D0, w) {
    const L = []; let q = stick(R, p), way = d; const n = max(2, Math.round(len / step));
    for (let i = 0; i <= n; i++) {
      const N = q[1], k = way[0] * N[0] + way[1] * N[1] + way[2] * N[2]; way = nrm(add3(way, N, -k)); L.push([q[0], N, way]); if (w && i > 1 && w(q[0], N) < 0.04) break;
      const a = (D0() - 0.5) * 2 * turn, s = crs(N, way); way = nrm([way[0] * cos(a) + s[0] * sin(a), way[1] * cos(a) + s[1] * sin(a), way[2] * cos(a) + s[2] * sin(a)]); q = stick(R, add3(q[0], way, step));
    }
    return L;
  }
  // a band laid along such a way: prof = [[across (-1..1), height, (u) => colour], ..], wide by wid(u)
  function band2(c, L, wid, prof) {
    const f = c.count, n = L.length - 1;
    L.forEach(([p, N, t], i) => { const u = i / n, s = crs(N, t), w = wid(u, i); prof.forEach(([x, h, col], j) => { const a = prof[max(0, j - 1)], b = prof[min(prof.length - 1, j + 1)], sl = -(b[1] - a[1]) / max(0.05, b[0] - a[0]), hh = h * w * (i === 0 || i === n ? 0 : 1), q = add3(add3(p, s, x * w), N, hh + 0.0015), nn = nrm(add3(N, s, sl)), k = col(u, i); c.vert(q[0], q[1], q[2], nn[0], nn[1], nn[2], k[0], k[1], k[2], x, u); }); });
    c.skin(f, L.length, prof.length);
  }
  // a crystal: six flat faces of unlike breadth, cut to a point off its middle
  function crys(c, p, d, l, r, D0, c0, c1) {
    const s = nrm(crs(abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d)), w = crs(d, s), A0 = [], turn = D0() * 6; let a = turn; for (let i = 0; i < 6; i++) { A0.push(a); a += TAU / 6 * (0.75 + 0.5 * D0()); }
    const at = (a1, k, h) => { const q = add3(add3(p, s, cos(a1) * r * k), w, sin(a1) * r * k); return add3(q, d, h); }, tip = add3(add3(p, d, l), s, (D0() - 0.5) * r), sh = 0.62 + 0.16 * D0();
    for (let i = 0; i < 6; i++) {
      const a0 = A0[i], a1 = i < 5 ? A0[i + 1] : A0[0] + TAU, q = [at(a0, 0.82, -0.01), at(a1, 0.82, -0.01), at(a0, 1, l * sh), at(a1, 1, l * (sh - 0.06))], N = nrm(crs([q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]])), T = nrm(crs([q[3][0] - q[2][0], q[3][1] - q[2][1], q[3][2] - q[2][2]], [tip[0] - q[2][0], tip[1] - q[2][1], tip[2] - q[2][2]])), k = 0.75 + 0.5 * D0(), C0 = c0.map((v) => v * k), C1 = c1.map((v) => v * k), M0 = C0.map((v, j) => lerp(v, C1[j], 0.45)), f = c.count;
      const V4 = (e, n, o) => c.vert(e[0], e[1], e[2], n[0], n[1], n[2], o[0], o[1], o[2], 0, 0); V4(q[0], N, C0); V4(q[1], N, C0); V4(q[2], N, M0); V4(q[3], N, M0); c.i.push(f, f + 1, f + 2, f + 1, f + 3, f + 2); V4(q[2], T, M0); V4(q[3], T, M0); V4(tip, T, C1); c.i.push(f + 4, f + 5, f + 6);
    }
  }
  // a boil, or a shell: a dome on the skin, its colours from the root up; hole: its top fallen in
  function dome(c, p, n, r, h, cols, hole, sides) {
    const s = nrm(crs(abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], n)), w = crs(n, s), f = c.count, m = cols.length, sd = sides || 7;
    for (let i = 0; i < m; i++) { const e = i / (m - 1), in0 = hole && i === m - 1, rr = in0 ? r * 0.26 : r * (hole ? 1 - 0.55 * e : cos(e * PI / 2 * 0.98) + 0.02), hh = in0 ? h * 0.25 : h * (hole ? e * 1.25 : sin(e * PI / 2)) - 0.004, nr = hole ? 0.8 : cos(e * PI / 2), nh = hole ? 0.5 : sin(e * PI / 2) + 0.1; for (let j = 0; j <= sd; j++) { const a = j / sd * TAU, x = cos(a), y = sin(a), q = [0, 1, 2].map((k) => p[k] + (s[k] * x + w[k] * y) * rr + n[k] * hh), N = nrm([0, 1, 2].map((k) => (s[k] * x + w[k] * y) * nr + n[k] * nh)), o = cols[i]; c.vert(q[0], q[1], q[2], N[0], N[1], N[2], o[0], o[1], o[2], 0, 0); } }
    c.skin(f, m, sd + 1);
  }
  const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], grey = (v) => [v, v, v];
  // a horn, old or black: ridged, bent, its point worn
  const horn = (c, h, c0, c1, k) => c.spike(h[0], nrm(h[1]), h[2] * (k || 1), h[3] * (k || 1), { sides: 7, segs: 8, bend: h[4], c0, c1, rad: (u) => pow(1 - u * 0.96, 0.75) * (1 + 0.09 * sin(u * 34) * (1 - u)) });
  // h: { g the skin it grows on, w(p, n) where, k the size of things there, n how many, line [from, to] the ridge of its back, horns }
  // cap: how many faces all of it may have; full: so many are there already (q: of that share)
  const full = (c, h, q) => c.i.length > h.cap * 3 * (q || 1), CAPS = { bat: 1500, spider: 1000, beetle: 880, mantis: 2050, worm: 1550 };
  const GROW = {
    elder(c, h, D0) {
      for (const q of h.horns || []) horn(c, q, [0.3, 0.25, 0.2], [0.66, 0.58, 0.46]);
      const R = h.R; for (const [p, n] of spots(R, 9 * h.n, 5, (p, n) => h.w(p, n) * ss(0.46, 0.56, vn(p[0] * 9 / h.k, p[1] * 9 / h.k, p[2] * 9 / h.k)), 0.03 * h.k)) { if (full(c, h)) break; const g = 0.7 + 0.6 * D0(); dome(c, p, n, (0.02 + 0.026 * D0()) * h.k, 0.011 * h.k, [[0.16 * g, 0.18 * g, 0.09 * g], [0.3 * g, 0.34 * g, 0.16 * g], [0.36 * g, 0.4 * g, 0.2 * g]], false, 6); for (let i = 0; i < 5; i++) c.spike(add3(p, n, 0.004), nrm([n[0] + (D0() - 0.5) * 1.4, n[1] * 0.7 - 0.25 + (D0() - 0.5), n[2] + (D0() - 0.5) * 1.4 - 0.3]), (0.03 + 0.05 * D0()) * h.k, 0.004 * h.k, { c0: [0.2, 0.24, 0.1], c1: [0.42, 0.46, 0.24], n }); }
    },
    fire(c, h, D0) {
      const hot = (s) => { const q = D0() * 9; return (u) => { const k = c01(sin(PI * min(1, u * 1.05)) * (0.72 + 0.6 * sin(u * 21 + q)) * s); return [0.16 + 0.95 * k, 0.05 + 0.5 * k * k, 0.03 + 0.12 * k * k]; }; }, ash = () => [0.09, 0.075, 0.07], out = () => [0.2, 0.16, 0.14];
      for (const [p] of spots(h.R, 8 * h.n, 21, h.w, 0.085 * h.k)) { if (full(c, h)) break; const a = D0() * TAU, r = D0(), H = hot(1.25), z = nrm([cos(a) * 0.8, 0, sin(a)]); band2(c, walk(h.R, p, z, (0.12 + 0.16 * r) * h.k, 0.024 * h.k, 0.9, D0, h.w), (u, i) => (0.021 + 0.01 * ((i * 7 % 3) - 1)) * h.k * (0.35 + 0.65 * sin(PI * c01(u))), [[-1, 0, out], [-0.62, 0.3, ash], [-0.2, 0.05, H], [0.2, 0.05, H], [0.62, 0.34, ash], [1, 0, out]]); }
    },
    frost(c, h, D0) {
      const lo = [0.3, 0.42, 0.52], hi = [0.8, 0.92, 1.0];
      for (const [p, n] of spots(h.R, 6 * h.n, 33, h.w, 0.11 * h.k)) for (let i = 0; i < 4; i++) { const l = (i ? 0.06 + 0.07 * D0() : 0.13 + 0.09 * D0()) * h.k, d = nrm([n[0] + (D0() - 0.5) * (i ? 1.3 : 0.4), n[1] + (D0() - 0.5) * (i ? 0.9 : 0.4), n[2] - 0.25 + (D0() - 0.5) * (i ? 1.3 : 0.4)]); crys(c, add3(add3(p, n, -0.008), [D0() - 0.5, 0, D0() - 0.5], (i ? 0.045 : 0) * h.k), d, l, l * (0.13 + 0.05 * D0()), D0, lo, hi); }
      for (const [p, n] of spots(h.R, 46 * h.n, 34, (p, n) => 0.25 + h.w(p, n), 0.012 * h.k)) { if (full(c, h)) break; c.spike(p, nrm([n[0] + (D0() - 0.5) * 0.9, n[1] + (D0() - 0.5) * 0.9, n[2] + (D0() - 0.5) * 0.9]), (0.016 + 0.03 * D0()) * h.k, 0.0035 * h.k, { c0: [0.55, 0.65, 0.72], c1: [0.95, 1, 1.05], n }); }
    },
    venom(c, h, D0) {
      for (const [p, n] of spots(h.R, 17 * h.n, 41, h.w, 0.042 * h.k)) { if (full(c, h, 0.72)) break; const r = (0.014 + 0.027 * D0() * D0()) * h.k, bad = D0() < 0.3, k = 0.8 + 0.4 * D0(); dome(c, p, n, r * 1.25, r * 1.05, bad ? [[0.26, 0.17, 0.14], [0.42, 0.25, 0.2], [0.55, 0.48, 0.22], [0.1, 0.1, 0.03]] : [[0.24, 0.2, 0.13], [0.42 * k, 0.33 * k, 0.17], [0.62 * k, 0.6 * k, 0.26 * k], [0.8 * k, 0.82 * k, 0.45 * k]], bad, 8); }
      for (const [p, n] of spots(h.R, 13 * h.n, 43, h.w, 0.05 * h.k)) { if (full(c, h)) break; c.spike(add3(p, n, -0.004), nrm([n[0] + (D0() - 0.5) * 0.4, n[1], n[2] - 0.55]), (0.05 + 0.055 * D0()) * h.k, 0.0095 * h.k, { sides: 5, segs: 2, c0: [0.2, 0.2, 0.11], c1: [0.62, 0.62, 0.34], bend: [0, 0, -0.02 * h.k] }); }
    },
    storm(c, h, D0) {
      const cold = () => [0.13, 0.11, 0.11], out = () => [0.22, 0.2, 0.2];
      const run = (p, d, len, w0, depth) => { if (full(c, h)) return; const q = D0() * 9, L = walk(h.R, p, d, len, max(0.022 * h.k, len / 40), 0.75, D0, h.w), H = (u) => { const k = c01((1 - 0.45 * u) * (0.75 + 0.5 * sin(u * 13 + q))); return [0.2 + 0.85 * k, 0.17 + 0.8 * k, 0.15 + 0.62 * k]; }; band2(c, L, (u) => w0 * h.k * (1 - 0.72 * u), [[-1, 0, out], [-0.42, 0.16, cold], [0, 0.1, H], [0.42, 0.16, cold], [1, 0, out]]); if (depth) for (let i = 2; i < L.length - 1; i += 2 + floor(D0() * 2)) { const [a, N, t] = L[i], s = crs(N, t), e = D0() < 0.5 ? 1 : -1; run(a, nrm(add3(t, s, e * (0.7 + 0.7 * D0()))), len * (0.3 + 0.25 * D0()), w0 * 0.62, depth - 1); } };
      const [a, b] = h.line; run(a, nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 0.95, 0.0165, 2);
    },
    tide(c, h, D0) {
      for (const [p, n] of spots(h.R, 5 * h.n, 51, h.w, 0.1 * h.k)) for (let i = 0; i < 4 && !full(c, h, 0.45); i++) { const q = stick(h.R, add3(p, [D0() - 0.5, D0() - 0.5, D0() - 0.5], 0.075 * h.k)), r = (0.011 + 0.012 * D0()) * h.k, k = 0.8 + 0.4 * D0(); dome(c, q[0], q[1], r * 1.3, r * 1.3, [[0.34 * k, 0.36 * k, 0.33 * k], [0.52 * k, 0.53 * k, 0.48 * k], [0.62 * k, 0.62 * k, 0.56 * k], [0.05, 0.06, 0.06]], true, 7); }
      // (weed hung over it, and the water at the ends of it)
      for (const [p, n] of spots(h.R, 13 * h.n, 53, (p, n) => ss(0.0, 0.35, h.w(p, n)), 0.045 * h.k)) { if (full(c, h)) break; const l = (0.09 + 0.14 * D0()) * h.k, k = 0.7 + 0.6 * D0(), d = nrm([n[0] + (D0() - 0.5) * 0.5, n[1] * 0.35, n[2] + (D0() - 0.5) * 0.5]), e = c.spike(p, d, l * 0.45, 0.0075 * h.k, { sides: 3, segs: 4, flat: 2.1, bend: [0, -l * 0.95, 0], c0: [0.16 * k, 0.24 * k, 0.15 * k], c1: [0.32 * k, 0.46 * k, 0.3 * k], rad: (u) => 1 - 0.75 * u }); if (D0() < 0.6) dome(c, e, [0, -1, 0], 0.0055 * h.k, 0.014 * h.k, [[0.3, 0.42, 0.5], [0.5, 0.66, 0.75], [0.6, 0.78, 0.88]], false, 5); }
    },
    shadow(c, h, D0) {
      for (const [p, n] of spots(h.R, 24 * h.n, 61, (p, n) => 0.3 + h.w(p, n), 0.03 * h.k)) { if (full(c, h)) break; const l = (0.13 + 0.2 * D0()) * h.k, k = 0.6 + 0.7 * D0(), b = [(D0() - 0.5) * 0.16 * h.k, (0.05 + 0.1 * D0()) * h.k, -(0.08 + 0.14 * D0()) * h.k]; for (let i = 0; i < 2; i++) c.spike(add3(p, n, -0.006), nrm([n[0] * 0.8 + (D0() - 0.5) * 0.3, n[1] * 0.55, n[2] * 0.6 - 0.75]), l * (i ? 0.6 : 1), (i ? 0.006 : 0.0115) * h.k, { sides: 3, segs: 5, flat: 0.45, bend: b.map((v) => v * (i ? 0.4 : 1)), c0: [0.075, 0.065, 0.085], c1: [0.27 * k, 0.2 * k, 0.36 * k], rad: (u) => (1 - u) * (1 + 0.5 * sin(u * 11 + i)) }); }
    },
    bone(c, h, D0) {
      const [a, b] = h.line, m = h.ribs || 5, L = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), iv = (k) => (u) => { const v = k * (0.95 - 0.35 * ss(0.75, 1, u) - 0.12 * D0()); return [0.72 * v, 0.66 * v, 0.53 * v]; }, dirt = () => [0.25, 0.2, 0.15];
      for (let i = 0; i < m; i++) { const u = (i + 0.35) / m, p = [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], size = 0.75 + 0.35 * sin(PI * (0.25 + 0.65 * u)); for (const s of [-1, 1]) band2(c, walk(h.R, add3(p, [s, 0, 0], 0.012), [s, 0, -0.32], (h.rib || 0.3) * size * (0.9 + 0.2 * D0()), max(0.054 * h.k, (h.rib || 0.3) * 16 * m / (0.27 * h.cap)), 0.12, D0, null), (v) => 0.0215 * h.k * size * (1.1 - 0.75 * v), [[-1, -0.15, dirt], [-0.62, 0.75, iv(0.85)], [0, 1.15, iv(1.15)], [0.62, 0.75, iv(0.85)], [1, -0.15, dirt]]); const q = stick(h.R, p); dome(c, add3(q[0], q[1], 0.006 * h.k), q[1], 0.036 * h.k * size, 0.034 * h.k * size, [[0.24, 0.2, 0.15], [0.6, 0.55, 0.43], [0.76, 0.7, 0.57]], false, 7); c.spike(add3(q[0], q[1], 0.02 * h.k), nrm([0, 0.75 * q[1][1] + 0.1, -0.7]), 0.085 * h.k * size, 0.017 * h.k * size, { sides: 5, segs: 3, c0: [0.62, 0.56, 0.44], c1: [0.82, 0.76, 0.64], bend: [0, 0.015, -0.01] }); }
      for (const q of h.horns || []) horn(c, [q[0], q[1], q[2] * 0.55, q[3] * 0.75, q[4] && q[4].map((v) => v * 0.5)], [0.42, 0.37, 0.28], [0.85, 0.8, 0.68]);
    },
    crystal(c, h, D0) {
      const lo = [0.1, 0.19, 0.26], hi = [0.62, 0.86, 0.95];
      for (const [p, n] of spots(h.R, 5 * h.n, 71, h.w, 0.14 * h.k)) { if (full(c, h)) break; const big = 0.75 + 0.55 * D0();
        for (let i = 0; i < 4; i++) { const l = (i ? 0.08 + 0.09 * D0() : 0.23 + 0.09 * D0()) * h.k * big, d = nrm([n[0] + (D0() - 0.5) * (i ? 1.2 : 0.5), n[1] + (D0() - 0.5) * (i ? 0.8 : 0.4), n[2] - 0.2 + (D0() - 0.5) * (i ? 1.2 : 0.5)]); crys(c, add3(add3(p, n, -0.014), [D0() - 0.5, 0, D0() - 0.5], (i ? 0.07 : 0) * h.k), d, l, l * (0.16 + 0.05 * D0()), D0, lo, hi); }
        // (the skin it broke, turned up about it)
        const s = nrm(crs([0.1, 1, 0.2], n)), w = crs(n, s); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + D0() * 0.5, o = [0, 1, 2].map((k) => s[k] * cos(a) + w[k] * sin(a)), q = stick(h.R, add3(p, o, (0.056 + 0.016 * D0()) * h.k)); c.spike(add3(q[0], q[1], -0.004), nrm(add3(q[1], o, 0.45)), (0.022 + 0.025 * D0()) * h.k, 0.015 * h.k, { sides: 4, flat: 0.6, turn: a, c0: [0.13, 0.12, 0.13], c1: [0.36, 0.3, 0.3] }); } }
    },
    abyss(c, h, D0) {
      for (const [p, n] of spots(h.R, 15 * h.n, 81, h.w, 0.065 * h.k)) { if (full(c, h, 0.6)) break; const l = (0.1 + 0.13 * D0()) * h.k; c.spike(add3(p, n, -0.008), nrm([n[0] + (D0() - 0.5) * 0.4, n[1], n[2] - 0.55]), l, l * 0.13, { sides: 5, segs: 4, bend: [0, 0.02 * h.k, -0.06 * h.k], c0: [0.07, 0.05, 0.06], c1: [0.2, 0.15, 0.17] }); }
      for (const q of h.horns || []) horn(c, q, [0.06, 0.045, 0.055], [0.2, 0.15, 0.17], 0.85);
      const out = () => [0.09, 0.04, 0.05], ed = () => [0.16, 0.05, 0.06];
      for (const [p] of spots(h.R, 7 * h.n, 83, h.w, 0.09 * h.k)) { if (full(c, h)) break; const q = D0() * 9, a = D0() * TAU, H = (u) => { const k = c01(sin(PI * u) * (0.7 + 0.5 * sin(u * 15 + q))); return [0.2 + 0.72 * k, 0.04 + 0.1 * k, 0.05 + 0.12 * k]; }; band2(c, walk(h.R, p, [cos(a), 0, sin(a)], (0.16 + 0.16 * D0()) * h.k, 0.026 * h.k, 0.6, D0, h.w), (u) => 0.0105 * h.k * (0.3 + 0.7 * sin(PI * u)), [[-1, 0, out], [-0.4, 0.5, ed], [0.4, 0.5, H], [1, 0, out]]); }
    },
  };
  // how what it already wears is changed: o its colour there, p, n; e: how far out on a limb (0 .. 1), t: how much of its back
  const WEAR = {
    elder(o, p, n, e, t) { const m = fbm(p[0] * 7, p[1] * 7, p[2] * 7), f = ss(0.45, 0.62, m) * max(0, n[1]); const g = 1 + 0.35 * (vn(p[0] * 30, p[1] * 30, p[2] * 30) - 0.4), s = max(bump(p[0] * 0.8 + p[2] * 0.5 + p[1] * 0.3, 0.05, 0.007), bump(p[0] * 0.75 + p[2] * 0.55 + p[1] * 0.3, 0.095, 0.006), bump(-p[0] * 0.6 + p[2] * 0.8, 0.13, 0.007)) * t; o[0] = lerp(o[0] * 0.82 * g, 0.62, f * 0.55); o[1] = lerp(o[1] * 0.84 * g, 0.72, f * 0.55); o[2] = lerp(o[2] * 0.82 * g, 0.42, f * 0.55); if (s > 0.02) { o[0] = lerp(o[0], 1.7, s * 0.8); o[1] = lerp(o[1], 1.35, s * 0.8); o[2] = lerp(o[2], 1.2, s * 0.8); } },
    fire(o, p, n, e, t) { const m = fbm(p[0] * 11, p[1] * 11, p[2] * 11), k = max(e * 0.9, t * ss(0.35, 0.65, m) * 0.85), a = ss(0.62, 0.72, m) * 0.5; for (let i = 0; i < 3; i++) o[i] = lerp(o[i], (0.17 + a) * (i ? 0.95 : 1.05), k); },
    frost(o, p, n, e, t) { const m = fbm(p[0] * 9, p[1] * 9, p[2] * 9), k = c01(e * 0.95 + ss(0.1, 0.8, n[1]) * ss(0.38, 0.6, m) * 0.75), g = (o[0] + o[1] + o[2]) / 3; for (let i = 0; i < 3; i++) o[i] = lerp(o[i], g, 0.6); o[0] = lerp(o[0], 1.2, k); o[1] = lerp(o[1], 1.22, k); o[2] = lerp(o[2], 1.25, k); },
    venom(o, p, n, e, t) { const m = fbm(p[0] * 8 + 4, p[1] * 8, p[2] * 8), v = ss(0.08, 0.0, abs(vn(p[0] * 13, p[1] * 13, p[2] * 13) - 0.5)) * 0.4, k = ss(0.5, 0.66, m); o[0] = lerp(o[0], 1.25, k * 0.55) * (1 - v * 0.55); o[1] = lerp(o[1], 1.2, k * 0.55) * (1 - v * 0.75); o[2] = lerp(o[2], 0.85, k * 0.5) * (1 - v * 0.4); },
    storm(o, p, n, e, t) { const m = fbm(p[0] * 10, p[1] * 10, p[2] * 10), k = c01(e * 0.6 + t * ss(0.42, 0.62, m) * 0.6); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], 0.3, k); },
    tide(o, p, n, e, t) { const r = vn(p[0] * 30, p[1] * 3, p[2] * 30), k = (0.72 + 0.5 * r) * (0.85 + 0.15 * n[1]); o[0] *= k * 0.95; o[1] *= k * 1.03; o[2] *= k * 1.05; const f = ss(0.55, 0.7, fbm(p[0] * 7, p[1] * 7, p[2] * 7)) * max(0, n[1]) * 0.5; o[1] = lerp(o[1], 0.95, f); },
    shadow(o, p, n, e, t) { const k = 1 - 0.72 * e; o[0] *= k * 0.95; o[1] *= k * 0.92; o[2] *= k; },
    bone(o, p, n, e, t) { const m = fbm(p[0] * 9, p[1] * 9, p[2] * 9), k = 0.5 + 0.48 * ss(0.4, 0.65, m); const g = (o[0] + o[1] + o[2]) / 3; for (let i = 0; i < 3; i++) o[i] = lerp(o[i], g, 0.75) * k * (1 - 0.35 * t * (1 - m)); },
    crystal(o, p, n, e, t) { const m = fbm(p[0] * 9, p[1] * 9, p[2] * 9), f = ss(0.55, 0.68, m) * 0.6; for (let i = 0; i < 3; i++) o[i] = lerp(o[i] * 0.88, [1.1, 1.45, 1.6][i], f * max(0.2, n[1])); },
    abyss(o, p, n, e, t) { const m = fbm(p[0] * 8, p[1] * 8, p[2] * 8), k = 1 - 0.5 * e, f = ss(0.52, 0.66, m) * 0.7; o[0] = lerp(o[0] * k, 2.3 * k, f); o[1] *= k * (1 - 0.35 * f); o[2] *= k * (1 - 0.25 * f); },
  };
  const ORN = {
    elder: { roughness: 0.8, emissive: 0 }, fire: { roughness: 0.85, emissive: 0xff5216, emissiveIntensity: 1.7 }, frost: { roughness: 0.16, emissive: 0x7ab4e0, emissiveIntensity: 0.16 }, venom: { roughness: 0.2, emissive: 0xb4c83c, emissiveIntensity: 0.16 }, storm: { roughness: 0.5, emissive: 0xffd878, emissiveIntensity: 2.2 },
    tide: { roughness: 0.14, emissive: 0 }, shadow: { roughness: 0.95, emissive: 0 }, bone: { roughness: 0.75, emissive: 0 }, crystal: { roughness: 0.1, emissive: 0x6cbcea, emissiveIntensity: 0.5 }, abyss: { roughness: 0.4, emissive: 0xe01c2c, emissiveIntensity: 1.5 },
  };
  const ornOf = (v) => (ORN[v] ? glowMat(Object.assign({ color: 0xffffff }, ORN[v])) : null);
  // ext(p): how far out on a limb a corner is, back(p, n): how much of the back; both from the plan, by the shape's name
  function worn(g, key, v, ext, back) {
    if (!WEAR[v]) return g;
    return gk('w|' + key + '|' + v, () => {
      const q = new THREE.BufferGeometry(); for (const k in g.attributes) if (k !== 'color') q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); q.boundingSphere = g.boundingSphere; q.userData = g.userData;
      const c = new Float32Array(g.attributes.color.array), P = g.attributes.position.array, N = g.attributes.normal.array, o = [0, 0, 0], p = [0, 0, 0], n = [0, 0, 0];
      for (let i = 0; i < c.length; i += 3) { for (let j = 0; j < 3; j++) { o[j] = pow(c[i + j], 1 / 2.2); p[j] = P[i + j]; n[j] = N[i + j]; } WEAR[v](o, p, n, ext ? c01(ext(p)) : 0, back ? c01(back(p, n)) : 0); for (let j = 0; j < 3; j++) c[i + j] = lin(o[j]); }
      q.setAttribute('color', new THREE.BufferAttribute(c, 3)); return q;
    });
  }
  function grown(key, v, h) { return gk('m|' + key + '|' + v, () => { const c = new Clay(), q = Object.assign({ k: 1, n: 1 }, h, { R: ground(h.g) }); GROW[v](c, q, dice(97)); return c.count ? c.geo() : null; }); }
  // a body dressed for its variant: every shape of it worn, and what grows laid on the joints named. hosts: { name: [joint, what grown() asks] }
  // (the hide's corners keep their places: only their colours are others)
  function mark(root, M, v, plan, wear, hosts) {
    if (!v || !GROW[v]) return; if (RAW) { M.orn = ornOf(v); M.all.push(M.orn); put(root, FACE(), M.orn); return; } const rev = {}; for (const k in wear) rev[wear[k][0].uuid] = [k, wear[k]];
    root.traverse((o) => { const r = o.isMesh && rev[(o.rest || o.geometry).uuid]; if (!r) return; const g = worn(r[1][0], plan + r[0], v, r[1][1], r[1][2]); if (o.rest) o.geometry.setAttribute('color', g.attributes.color); else o.geometry = g; });
    M.orn = ornOf(v); M.all.push(M.orn);
    if (v === 'tide') M.skin.roughness *= 0.55; // (wet through)
    const on = Object.keys(hosts).filter((k) => !hosts[k][1].only || hosts[k][1].only.includes(v)), big = (k) => (hosts[k][1].k || 1) * (hosts[k][1].n || 1), all = on.reduce((s, k) => s + big(k), 0);
    for (const k of on) { const [at, h] = hosts[k]; h.cap = CAPS[plan] * big(k) / all * (v === 'abyss' ? 0.72 : v === 'shadow' ? 0.93 : v === 'bone' ? 0.94 : 1); const g = grown(plan + k, v, h); if (g) { if (h.rig) h.rig.add(g, M.orn); else put(at, g, M.orn); } }
  }

  // ---------------------------------------------------------------- who wears them: the common foes of these five plans, their variants and your own of them.
  // (The fields' foes of the same plan have bodies of their own; without gfx.js's fields the old ones stay)
  for (const k in PLAN) {
    const old = B[k];
    B[k] = function (root, M, opts, def) {
      if (!DEF || !SS()) return old.apply(this, arguments);
      return PLAN[k](root, M, DEF, opts);
    };
  }
  const bm0 = E.buildModel;
  E.buildModel = function (def, opts) {
    if (!def || !PLAN[def.plan] || def.fieldFoe || def.look || !(G.GFX && G.GFX.S)) return bm0.call(this, def, opts);
    const was = DEF, was2 = RAW; DEF = def; RAW = !!(opts && opts.raw);
    try {
      const m = bm0.call(this, Object.assign({}, def, { orn: null }), Object.assign({}, opts, { raw: true }));
      m.inner.traverse((o) => { if (o.isMesh) o.castShadow = !o.userData.noShade; });
      return m;
    } catch (e) { console.warn('foebody_b: ' + def.id, e); DEF = null; return bm0.call(this, def, opts); } finally { DEF = was; RAW = was2; }
  };

  // the worm: where it has been is told by the ground it covered, not by frames gone by (it kept 120 of them: standing, or at a high frame
  // rate, its lengths ran together into one lump); and the lengths that have no trail to lie on yet lie in bends behind the rest
  const worm0 = E.Enemy.prototype.animateWorm;
  const BENDS = [0, 0.8, 0.55, -0.7, -1.05, -0.7, 0.65, 1.05, 0.6];   // (not in a line, out through the wall behind)
  const DROP = [0.13, 0.21, 0.2, 0.175, 0.15, 0.12, 0.09, 0.065, 0.04];   // (behind its raised head it lies on the floor: it hung a hand above it)
  if (worm0) E.Enemy.prototype.animateWorm = function () {
    const r = worm0.apply(this, arguments), m = this.model, J = m && m.J, T = this.trail; if (!m || !m.rig || !J.segs || !T) return r;
    J.segs.forEach((s, i) => { s.position.y -= DROP[i]; });
    const step = 0.55 * m.scale; let L = 0; for (let i = 0; i + 1 < T.length && L < step * 10; i++) L += T[i].distanceTo(T[i + 1]);
    if (T.length > 2 && T[0].distanceTo(T[1]) < 0.05 * m.scale) T.shift();
    if (L >= step * J.segs.length) return r;
    let p = J.head.position, dx = 0, dz = -1;
    J.segs.forEach((s, i) => {
      const k = c01(((i + 1) * step - L) / step); // (0: it has its place on the trail)
      if (k > 0) { const c = BENDS[i], a = dx * cos(c) - dz * sin(c), b = dx * sin(c) + dz * cos(c); s.position.x = lerp(s.position.x, p.x + a * 0.55, k); s.position.z = lerp(s.position.z, p.z + b * 0.55, k); s.position.y = max(s.position.y, 0.46 - i * 0.033); s.rotation.y = atan2(p.x - s.position.x, p.z - s.position.z); }
      const e = s.position.x - p.x, f = s.position.z - p.z, l = hypot(e, f); if (l > 0.1) { dx = e / l; dz = f / l; } p = s.position;
    });
    return r;
  };
  // dead: a mantis laid out by foemotion.js on its back or its side has its scythes told from the other way round (its numbers count on)
  const EP = E.Enemy.prototype, dead0 = EP.updateDeath, gone0 = EP.remove;
  EP.updateDeath = function () { const m = this.model, f = this._fall; if (m && m.refold && f && !f.refold) { f.refold = true; if (f.kind === 'back' || f.kind === 'side') for (const a of m.refold) a.el.rotation.x += TAU; } return dead0.apply(this, arguments); };
  // (what was made for the one body alone - a skin that moves - goes with it)
  EP.remove = function () { const m = this.model, r = gone0.apply(this, arguments); if (m && m.sheets) for (const s of m.sheets) s.geometry.dispose(); return r; };
  // what the variants wear and grow, for the start to make while it waits anyway (warmup.js W.later): none is carved in play
  G.FoeBodyB = { jobs: () => (G.ENEMIES || []).filter((d) => PLAN[d.plan] && d.variant && GROW[d.variant] && !d.fieldFoe && !d.look && !d.base).map((d) => ({ k: 'marks ' + d.id, ms: 10, run: () => E.buildModel(d, { scale: 1 }) })) };
})();
