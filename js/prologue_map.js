'use strict';
// The prologue's place (G.PrologueMap): one way from the bottom of a lift, through old diggings and the vaults the miners broke into, down to
// the lift that leads to the hall. Laid out by hand (LAYOUT); what happens in it is prologue.js's.
//   build()  the world (G.World), w.prologue = { cages, bars, spots, ... } for prologue.js to move and to look at
// The rock is one skin drawn from a field of distances: each room and gallery is a shape (a run of a radius, or a box) with a height and an
// arched roof, joined smoothly, roughened by noise. The same field gives the boxes that stop you, so the wall is where it is seen.
(function () {
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, U = G.U, V = U.V, T = G.Terrain;
  const P = () => G.Props, PG = () => G.Props.PG;
  const PM = (G.PrologueMap = {});
  const Mx = (x, y, z, sx, sy, sz, rx, ry, rz) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), V(sx, sy, sz));

  // damp brown rock, the vaults' paler stone, lamps of oil: the diggings' own colours, a little darker so that a lamp leads the eye
  G.Tex.BIOMES.prologue = { name: '古い坑道', stone: '#978c7c', stone2: '#7c7264', floor: '#5a4e42', trim: '#b0a490', rock: '#5e564e', wood: '#86735a', fog: '#352c27', fogD: 0.017, hemiS: '#a9a6a4', hemiG: '#5c4c3e', hemiI: 3.1, amb: 0.7, moon: '#a8b4d0', moonI: 0.45, torch: '#ffb068', cloth: '#5a2a1e', accent: 'bones', floorTex: 'earth' };

  // ---------------------------------------------------------------- the lay of it
  // rooms of rock: a run from a to b of radius r (or a box), its floor at y, h high, ar how round the roof meets the walls, amp how rough.
  // fl(x, z): the floor's height there where it is not y (null: no floor, a drop)
  const W = 100, D = 140;
  const CHASM = { x0: 41.6, x1: 46.2 }, PIT = { z0: 50, z1: 64, y: 5.5 }, LEDGE = 38.6;
  const ROOMS = [
    { id: 'shaft', box: [8.2, 124.2, 15.8, 131.8], y: 0, h: 34, ar: 0.8, amp: 0.45 },
    { id: 'way1', a: [15, 128], b: [30, 127], r: 2.5, y: 0, h: 4.1, ar: 2.2, amp: 0.8 },
    { id: 'chasm', a: [35, 126.5], b: [53, 125], r: 5.6, y: 0, h: 10, ar: 4.6, amp: 1.1, pit: 1, fl: (x) => (x > CHASM.x0 && x < CHASM.x1 ? null : 0) },
    { id: 'way2', a: [55, 125], b: [75, 120.6], r: 2.7, y: 0, h: 4.1, ar: 2.3, amp: 0.8 },
    { id: 'lamp', a: [80, 118], b: [82, 118], r: 5.8, y: 0, h: 7, ar: 4.4, amp: 1 },
    { id: 'way3', a: [82, 114], b: [82, 107], r: 2.9, y: 0, h: 4.6, ar: 2.4, amp: 0.8 },
    { id: 'gallery', box: [76.5, 82.5, 87.5, 107.5], y: 0, h: 7.4, ar: 0.2, amp: 0, stone: 1 },
    { id: 'way4', a: [77, 88], b: [68, 88], r: 2.7, y: 0, h: 4.4, ar: 2.4, amp: 0.8 },
    { id: 'hall', a: [56, 89], b: [60, 86], r: 10, y: 0, h: 11.5, ar: 7, amp: 1.2 },
    { id: 'way5', a: [47, 90], b: [38, 91.5], r: 2.8, y: 0, h: 4.5, ar: 2.4, amp: 0.8 },
    { id: 'ogre', a: [28, 92], b: [30, 92], r: 9.6, y: 0, h: 11, ar: 7, amp: 1.2 },
    { id: 'narrow', a: [27, 84], b: [27, 69], r: 2.0, y: 0, h: 3.7, ar: 1.8, amp: 0.6 },
    { id: 'pit', a: [27, 65.5], b: [27, 45], r: 8.2, y: 0, h: 17, ar: 7, amp: 1.2, pit: 1, fl: (x, z) => (z >= PIT.z1 ? 0 : z >= PIT.z0 ? null : PIT.y) },
    { id: 'ledge', a: [33, 45], b: [39, 45.5], r: 3.3, y: PIT.y, h: 5.2, ar: 3, amp: 0.8, fl: (x) => (x < LEDGE ? PIT.y : 0) },
    { id: 'drop', a: [47, 46], b: [48, 46], r: 9.4, y: 0, h: 13, ar: 7, amp: 1.2, fl: (x) => (x < LEDGE ? PIT.y : 0) },
    { id: 'way6', a: [55, 47], b: [62, 49], r: 2.7, y: 0, h: 4.2, ar: 2.3, amp: 0.8 },
    { id: 'store', a: [66, 50], b: [68, 50], r: 5, y: 0, h: 5.6, ar: 3.8, amp: 0.9 },
    { id: 'way7', a: [71, 51], b: [80, 53], r: 2.7, y: 0, h: 4.2, ar: 2.3, amp: 0.8 },
    { id: 'nest', a: [84, 52], b: [84, 29], r: 6.8, y: 0, h: 10, ar: 5.6, amp: 1.2 },
    { id: 'way8', a: [79, 28], b: [69, 28], r: 2.5, y: 0, h: 4.2, ar: 2.3, amp: 0.8 },
    { id: 'vault', box: [58.5, 22.5, 70.5, 33.5], y: 0, h: 5.6, ar: 0.2, amp: 0, stone: 1 },
    { id: 'link', box: [53, 25.2, 60, 30.8], y: 0, h: 4.4, ar: 0.2, amp: 0, stone: 1 },
    { id: 'crypt', box: [26.5, -3, 54.5, 29.5], y: 0, h: 15, ar: 0.2, amp: 0, stone: 1 },
    { id: 'end', a: [12.5, 16], b: [12.5, 16], r: 10.6, y: 0, h: 36, ar: 3, amp: 1.3 },
  ];
  // holes in the roof with the night over them: x, z, how wide, from where to where, the light that comes down (its place, its strength)
  const HOLES = [[44, 126.2, 1.9, 7, 21, 6.4, 30], [57.2, 87.2, 2.2, 8.5, 23, 7.6, 34], [27, 57, 2.6, 13.5, 28, 10.5, 44], [47, 46, 2, 10, 24, 8.4, 34]].map(([x, z, r, y, top, ly, i]) => ({ hole: 1, a: [x, z], b: [x, z], r, y, h: top - y, ar: 0.4, amp: 0.7, top, ly, i }));
  // the vaults' insides (their walls a metre thick round them)
  const STONE = { gallery: [77, 83, 87, 107], vault: [59, 23, 70, 33], link: [55, 25.7, 58, 30.3], crypt: [27, 0, 54, 29] };
  const LAYOUT = (PM.LAYOUT = {
    W, D, CHASM, PIT, LEDGE, STONE,
    cageA: { x: 12, z: 128 }, cageB: { x: 12.5, z: 15 },
    gun: { x: 81.4, z: 118.6 }, melee: { x: 25.6, z: 82.4 }, crate: { x: 69.4, z: 48.6 }, chest: { x: 64.5, z: 24.4 }, gateX: 40,
  });

  // ---------------------------------------------------------------- the field of distances
  const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sm = (t) => t * t * (3 - 2 * t);
  function n3(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k), L = (a, b, t) => a + (b - a) * t;
    return L(L(L(hash3(i, j, k), hash3(i + 1, j, k), u), L(hash3(i, j + 1, k), hash3(i + 1, j + 1, k), u), v), L(L(hash3(i, j, k + 1), hash3(i + 1, j, k + 1), u), L(hash3(i, j + 1, k + 1), hash3(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
  }
  const rough = (x, y, z) => 0.52 * n3(x * 0.33 + 7, y * 0.3, z * 0.33) + 0.27 * n3(x * 0.85, y * 0.8 + 3, z * 0.85) + 0.12 * n3(x * 2, y * 2, z * 2 + 5);
  // the plan of a room at (x, z): how far outside it (below 0: inside)
  function plan(r, x, z) {
    if (r.box) { const cx = (r.box[0] + r.box[2]) / 2, cz = (r.box[1] + r.box[3]) / 2, qx = Math.abs(x - cx) - (r.box[2] - r.box[0]) / 2, qz = Math.abs(z - cz) - (r.box[3] - r.box[1]) / 2; return Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)); }
    const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - r.a[0]) * dx + (z - r.a[1]) * dz) / l)) : 0;
    return Math.hypot(x - r.a[0] - dx * t, z - r.a[1] - dz * t) - r.r;
  }
  const bounds = (r) => (r.box ? r.box : [Math.min(r.a[0], r.b[0]) - r.r, Math.min(r.a[1], r.b[1]) - r.r, Math.max(r.a[0], r.b[0]) + r.r, Math.max(r.a[1], r.b[1]) + r.r]);
  for (const r of ROOMS.concat(HOLES)) r.bb = bounds(r);
  const near = (x0, z0, x1, z1, pad, list) => (list || ROOMS).filter((r) => r.bb[0] - pad < x1 && r.bb[2] + pad > x0 && r.bb[1] - pad < z1 && r.bb[3] + pad > z0);
  // the rock at a point, of the rooms in the list: below 0 is open air. pl: their plans at (x, z), worked out once a column
  const K = 1.5;
  function field(L, pl, x, y, z, plain) {
    let d = 1e9, wa = 0, ws = 0;
    for (let i = 0; i < L.length; i++) {
      const r = L[i], q1 = pl[i] + r.ar, q2 = y - r.y - (r.h - r.ar), a = q1 > 0 ? q1 : 0, b = q2 > 0 ? q2 : 0;
      const p = Math.min(Math.max(q1, q2), 0) + (a && b ? Math.hypot(a, b) : a + b) - r.ar;
      const w = Math.exp(-2.2 * Math.max(-3, Math.min(5, p))); wa += r.amp * w; ws += w;
      if (d > 1e8) d = p; else { const h = Math.max(K - Math.abs(d - p), 0) / K; d = Math.min(d, p) - h * h * K * 0.25; }
    }
    return plain || Math.abs(d) > 1.6 ? d : d + rough(x, y, z) * (wa / ws);
  }
  // the innermost room at (x, z), its plan's distance; the floor there (null: none)
  function roomAt(x, z) { let b = null, bd = 1e9; for (const r of ROOMS) { if (x < r.bb[0] - 2 || x > r.bb[2] + 2 || z < r.bb[1] - 2 || z > r.bb[3] + 2) continue; const s = plan(r, x, z); if (s < bd) { bd = s; b = r; } } return b ? { r: b, s: bd, y: b.fl ? b.fl(x, z) : b.y } : null; }
  PM.roomAt = roomAt;

  const TURN = [[0, 3.4], [0.72, 5.3], [0.26, 4.4], [-0.38, 4]].map(([a, m]) => [Math.cos(a), Math.sin(a), 1 / m]);
  // (the rock is colder where the night comes in)
  const COLD = [[44, 126, 12, 1], [27, 57, 14, 1], [57, 87, 11, 0.6], [47, 46, 10, 0.6], [12.5, 15, 13, 0.7]];
  const cold = (x, z) => { let k = 0; for (const [a, b, r, m] of COLD) k = Math.max(k, m * Math.min(1, Math.max(0, 1.35 * (1 - Math.hypot(x - a, z - b) / r)))); return k; };

  // (and pale where it looks up into the holes: how much of the sky a stone there has)
  const RIMS = HOLES.map((h) => [h.a[0], h.a[1], h.r + 2.4, h.y + 1.5, 9]).concat([[12.5, 15, 13, 17, 14]]);
  const pale = (x, y, z) => { for (const [a, b, r, y0, l] of RIMS) if (y > y0 && Math.hypot(x - a, z - b) < r) { const k = Math.min(1, (y - y0) / l); return k * k; } return 0; };

  // ---------------------------------------------------------------- the skin (naive surface nets, tile by tile)
  function skin(w) {
    const S = 0.62, TN = 20, G0 = w.batch._grp('rock'), NX = Math.ceil(W / S) + 6, NZ = Math.ceil(D / S) + 6;
    const tn = T.noise(77);
    for (let tz = -4; tz < NZ; tz += TN) for (let tx = -4; tx < NX; tx += TN) {
      const L = near(tx * S, tz * S, (tx + TN) * S, (tz + TN) * S, 2.4, ROOMS.concat(HOLES)); if (!L.length || L.every((r) => r.stone)) continue;
      let y0 = 1e9, y1 = -1e9; for (const r of L) { y0 = Math.min(y0, r.pit ? -13 : r.y - 1.2); y1 = Math.max(y1, r.y + r.h + 2.2); }
      const j0 = Math.floor(y0 / S), ny = Math.ceil(y1 / S) - j0, n = TN + 2, nn = n * n, val = new Float32Array(n * n * (ny + 2)), pl = new Array(L.length);
      // (samples from -1 to TN, one beyond on the low side, so that two tiles make the same faces at their seam)
      let any = false, pos = false;
      for (let kz = 0; kz < n; kz++) for (let kx = 0; kx < n; kx++) {
        const x = (tx + kx - 1) * S, z = (tz + kz - 1) * S; for (let i = 0; i < L.length; i++) pl[i] = plan(L[i], x, z);
        for (let ky = 0; ky < ny + 2; ky++) { const v = field(L, pl, x, (j0 + ky - 1) * S, z); val[ky * nn + kz * n + kx] = v; if (v < 0) any = true; else pos = true; }
      }
      if (!any || !pos) continue;
      const vid = new Int32Array(n * n * (ny + 2)).fill(-1), vx = [], at = (kx, ky, kz) => ky * nn + kz * n + kx;
      const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8);
      for (let ky = 0; ky < ny + 1; ky++) for (let kz = 0; kz < n - 1; kz++) for (let kx = 0; kx < n - 1; kx++) {
        let m = 0; for (let q = 0; q < 8; q++) { c[q] = val[at(kx + (q & 1), ky + (q >> 2), kz + ((q >> 1) & 1))]; if (c[q] < 0) m |= 1 << q; }
        if (!m || m === 255) continue;
        let px = 0, py = 0, pz = 0, k = 0;
        for (const [a, b] of E) { if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); px += (a & 1) + ((b & 1) - (a & 1)) * t; pz += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; py += (a >> 2) + ((b >> 2) - (a >> 2)) * t; k++; }
        // (the way out of the rock: down the field)
        const gx = c[0] + c[2] + c[4] + c[6] - c[1] - c[3] - c[5] - c[7], gz = c[0] + c[1] + c[4] + c[5] - c[2] - c[3] - c[6] - c[7], gy = c[0] + c[1] + c[2] + c[3] - c[4] - c[5] - c[6] - c[7], l = Math.hypot(gx, gy, gz) || 1;
        vid[at(kx, ky, kz)] = vx.length; vx.push([(tx + kx - 1 + px / k) * S, (j0 + ky - 1 + py / k) * S, (tz + kz - 1 + pz / k) * S, gx / l, gy / l, gz / l]);
      }
      const tri = (A, B, C) => {
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], qx = C[0] - A[0], qy = C[1] - A[1], qz = C[2] - A[2];
        let fx = uy * qz - uz * qy, fy = uz * qx - ux * qz, fz = ux * qy - uy * qx; const l = Math.hypot(fx, fy, fz); if (l < 1e-7) return; fx /= l; fy /= l; fz /= l;
        if (fx * (A[3] + B[3] + C[3]) + fy * (A[4] + B[4] + C[4]) + fz * (A[5] + B[5] + C[5]) < 0) { const t = B; B = C; C = t; fx = -fx; fy = -fy; fz = -fz; }
        const ax = Math.abs(fx), ay = Math.abs(fy), az = Math.abs(fz), base = G0.p.length / 3;
        for (const q of [A, B, C]) {
          G0.p.push(q[0], q[1], q[2]);
          const nx = q[3] * 0.62 + fx * 0.38, my = q[4] * 0.62 + fy * 0.38, nz = q[5] * 0.62 + fz * 0.38, nl = Math.hypot(nx, my, nz) || 1; G0.n.push(nx / nl, my / nl, nz / nl);
          // (laid on from three sides, each turned its own way and at its own size, and pulled about over some metres: the same patch is not
          // seen again beside itself on a high wall)
          const wu = 1.25 * n3(q[0] * 0.21 + 3, q[1] * 0.21, q[2] * 0.21), wv = 1.05 * n3(q[0] * 0.19, q[1] * 0.19 + 31, q[2] * 0.19), R = ay > ax && ay > az ? (fy > 0 ? 0 : 1) : ax > az ? 2 : 3;
          const a0 = (R < 2 ? q[0] : R === 2 ? q[2] : q[0]) + wu, b0 = (R < 2 ? -q[2] : q[1]) + wv, [cs, sn, us] = TURN[R]; G0.u.push((a0 * cs - b0 * sn) * us, (a0 * sn + b0 * cs) * us);
          // (beds of stone that dip a little, hollows darker, the foot of the wall dark and damp)
          const bed = 0.5 + 0.5 * Math.sin((q[1] + q[0] * 0.12 + n3(q[0] * 0.2, 2, q[2] * 0.2) * 1.6) * 2.1), big = tn(q[0] * 0.13 + 40, q[2] * 0.13 + q[1] * 0.1), hol = n3(q[0] * 0.85, q[1] * 0.8 + 3, q[2] * 0.85);
          const f = (0.8 + 0.06 * bed + 0.3 * big) * (1 - 0.2 * Math.max(0, hol)) * (0.66 + 0.34 * Math.min(1, Math.max(0, (q[1] + 0.2) / 2.2)));
          const ck = cold(q[0], q[2]), up = 1 + 2.4 * pale(q[0], q[1], q[2]); G0.c.push(f * (1.02 + 0.06 * bed - 0.24 * ck) * up, f * (1 - 0.03 * ck) * up, f * (0.98 - 0.06 * bed + 0.22 * ck) * up);
        }
        G0.i.push(base, base + 1, base + 2);
      };
      const quad = (a, b, cc, d) => { const i0 = vid[a], i1 = vid[b], i2 = vid[cc], i3 = vid[d]; if (i0 < 0 || i1 < 0 || i2 < 0 || i3 < 0) return; tri(vx[i0], vx[i1], vx[i2]); tri(vx[i0], vx[i2], vx[i3]); };
      for (let ky = 1; ky < ny + 1; ky++) for (let kz = 1; kz < n - 1; kz++) for (let kx = 1; kx < n - 1; kx++) {
        const o = val[at(kx, ky, kz)] < 0;
        if (o !== val[at(kx + 1, ky, kz)] < 0) quad(at(kx, ky - 1, kz - 1), at(kx, ky, kz - 1), at(kx, ky, kz), at(kx, ky - 1, kz));
        if (o !== val[at(kx, ky, kz + 1)] < 0) quad(at(kx - 1, ky - 1, kz), at(kx, ky - 1, kz), at(kx, ky, kz), at(kx - 1, ky, kz));
        if (ky < ny && o !== val[at(kx, ky + 1, kz)] < 0) quad(at(kx - 1, ky, kz - 1), at(kx, ky, kz - 1), at(kx, ky, kz), at(kx - 1, ky, kz));
      }
    }
  }
  // the faces of the two gaps and of the ledge: rock with some body to it, before the straight cut of the ground
  function faces(w) {
    const G0 = w.batch._grp('rock'), S = 0.62;
    const face = (alongX, at, out, u0, u1, y1, y0, m) => {
      const nu = Math.round((u1 - u0) / S), nv = Math.round((y1 - y0) / S), base = G0.p.length / 3, sd = at * 0.37;
      const off = (u, y) => 0.04 + m * Math.min(1, (y1 - y) / 1.5) * Math.max(0, 0.42 + 0.5 * n3(u * 0.42 + sd, y * 0.36, sd) + 0.26 * n3(u * 1.05, y * 1.2 + sd, 7) + 0.1 * n3(u * 2.4, y * 2.6, sd));
      const [cs, sn, us] = TURN[alongX ? 3 : 2], pt = (u, y) => { const o = at + out * off(u, y); return alongX ? [u, y, o] : [o, y, u]; };
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = u0 + i * (u1 - u0) / nu, y = y1 - j * (y1 - y0) / nv, q = pt(u, y), e = 0.2, du = (off(u + e, y) - off(u - e, y)) / (2 * e), dy = (off(u, Math.min(y1, y + e)) - off(u, y - e)) / (2 * e), l = Math.hypot(du, dy, 1);
        G0.p.push(q[0], q[1], q[2]); if (alongX) G0.n.push(-du / l, -dy / l, out / l); else G0.n.push(out / l, -dy / l, -du / l);
        const a = u + 1.2 * n3(u * 0.2, y * 0.2, sd), b = y + 1.1 * n3(u * 0.2 + 9, y * 0.2, sd); G0.u.push((a * cs - b * sn) * us, (a * sn + b * cs) * us);
        const ck = cold(q[0], q[2]), f = 0.95 + 0.22 * n3(u * 0.6, y * 0.7, sd + 3) - 0.3 * Math.min(1, (y1 - y) / 11) + 0.16 * Math.max(0, 1 - (y1 - y) / 0.5); G0.c.push(f * (1.05 - 0.24 * ck), f * (1 - 0.03 * ck), f * (0.95 + 0.22 * ck));
      }
      // (turned the way it looks)
      const flip = alongX ? out > 0 : out < 0;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) G0.i.push(a, c, b, b, c, d); else G0.i.push(a, b, c, b, d, c); }
    };
    face(false, CHASM.x0, 1, 119, 133.4, 0.02, -11, 1); face(false, CHASM.x1, -1, 118, 132.4, 0.02, -11, 1);
    face(true, PIT.z1, -1, 17.4, 36.6, 0.02, -11, 1); face(true, PIT.z0, 1, 17.4, 36.6, PIT.y + 0.02, -11, 0.7);
    face(false, LEDGE, 1, 40.6, 50.4, PIT.y + 0.02, -0.3, 0.8);
  }
  // the night in the holes of the roof: a pale round of it at the top, a shaft of its light under it
  const BEAM = {
    vertexShader: 'varying vec3 n, e; varying float h; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); h = uv.y; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 col; uniform float k; varying vec3 n, e; varying float h; void main(){ float a = abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(col * k * a * a * smoothstep(0., .3, h) * (.3 + .7 * h), 1.); }',
  };
  const SKY = {
    vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float t, r; varying vec2 p;
      float h(vec2 a){ return fract(sin(dot(a, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 a){ vec2 i = floor(a), f = fract(a); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
      void main(){ vec2 a = p * .42 + vec2(t * .035, t * .02); float c = n(a) * .55 + n(a * 2.1 + 7.) * .28 + n(a * 4.3 - 3.) * .17, m = smoothstep(r, 0., length(p - vec2(r * .22, -r * .15)));
        vec3 k = mix(vec3(.018, .034, .085), vec3(.17, .235, .38), smoothstep(.34, .72, c)); k += vec3(.3, .37, .5) * m * m * (.25 + .75 * smoothstep(.62, .4, c));
        vec2 s = p * 5., g = floor(s); float q = h(g); k += vec3(.75, .85, 1.) * step(.955, q) * smoothstep(.2, .05, length(fract(s) - .5)) * smoothstep(.5, .36, c); gl_FragColor = vec4(k, 1.); }`,
  };
  const DUST = {
    vertexShader: 'attribute vec4 q; uniform float t; varying float a; void main(){ vec3 p = position; float y = fract(q.x - t * q.y); p.y = y * q.w; p.x += sin(t * .23 + q.z) * .35; p.z += cos(t * .19 + q.z * 1.7) * .35; vec4 m = modelViewMatrix * vec4(p, 1.); a = smoothstep(0., .12, y) * smoothstep(1., .8, y) * (.45 + .55 * sin(t * .9 + q.z * 5.)); gl_PointSize = clamp(34. / -m.z, 1.2, 5.); gl_Position = projectionMatrix * m; }',
    fragmentShader: 'uniform vec3 col; varying float a; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(col * a * smoothstep(.5, .1, d), 1.); }',
  };
  function nights(w, rng) {
    const X = w.prologue; X.time = { value: 0 };
    w.deferred.push((grp) => {
      const put = (m, x, y, z, ro) => { m.position.set(x, y, z); m.renderOrder = ro || 0; m.matrixAutoUpdate = false; m.updateMatrix(); grp.add(m); };
      const mat = (S, u) => new THREE.ShaderMaterial(Object.assign({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }, S));
      const beam = (x, z, r, y0, y1, k) => put(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.75, r * 1.45, y1 - y0, 28, 1, true), mat(BEAM, { col: { value: new THREE.Color('#8fa9da') }, k: { value: k } })), x, (y0 + y1) / 2, z, 8);
      // (what floats in it)
      const dust = (x, z, r, y0, y1, n) => {
        const g = new THREE.BufferGeometry(), p = [], q = []; for (let i = 0; i < n; i++) { const a = rng.range(0, 6.3), d = r * 1.2 * Math.sqrt(rng.next()); p.push(Math.cos(a) * d, 0, Math.sin(a) * d); q.push(rng.next(), rng.range(0.012, 0.03), rng.range(0, 6.3), y1 - y0); }
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); const m = new THREE.Points(g, mat(DUST, { col: { value: new THREE.Color('#a9bfe8') }, t: X.time })); m.frustumCulled = false; put(m, x, y0, z, 9);
      };
      // (the sky: clouds going over with the moon behind them, a few stars between)
      const sky = (x, z, r, y) => put(new THREE.Mesh(new THREE.CircleGeometry(r, 28).rotateX(Math.PI / 2), new THREE.ShaderMaterial(Object.assign({ uniforms: { t: X.time, r: { value: r } } }, SKY))), x, y, z);
      for (const h of HOLES) { const y0 = h.a[1] === 126.2 || h.a[1] === 57 ? -7 : 0; sky(h.a[0], h.a[1], h.r + 1, h.top - 0.9); beam(h.a[0], h.a[1], h.r * 1.15, y0, h.y + 5, 0.13); beam(h.a[0] + 0.3, h.a[1] - 0.2, h.r * 0.6, y0, h.y + 6, 0.11); dust(h.a[0], h.a[1], h.r, y0, h.y + 1, 70); }
      sky(12.5, 15, 12, 34.6); beam(12.5, 15, 4.4, 0, 33, 0.08); dust(12.5, 15, 4.5, 0, 14, 80);
    });
    for (const h of HOLES) w.addLight(h.a[0], h.ly, h.a[1], { flame: 0, intensity: h.i, range: 24, color: '#a9c0ee', prio: 2.2, emit: false, steady: true });
  }
  // the boxes that stop you: columns of half a metre behind the skin of the walls, and the roof's underside over every metre of the floor
  function rockBoxes(w) {
    const C = 0.5, NX = W / C, NZ = D / C, open = new Uint8Array(NX * NZ), top = new Float32Array(NX * NZ);
    for (let kz = 0; kz < NZ; kz++) for (let kx = 0; kx < NX; kx++) {
      const x = (kx + 0.5) * C, z = (kz + 0.5) * C, L = near(x, z, x, z, 2.5); if (!L.length) continue;
      const pl = L.map((r) => plan(r, x, z)); let m = 1e9, b = null, tp = 0; L.forEach((r, i) => { if (pl[i] < m) { m = pl[i]; b = r; } if (pl[i] < 2) tp = Math.max(tp, r.y + r.h + 2); });
      if (m > 1.8) continue;
      const fy = b.fl ? b.fl(x, z) : b.y, y = fy === null ? b.y : fy, i = kz * NX + kx; top[i] = tp;
      open[i] = field(L, pl, x, y + 0.4, z) < 0.02 && field(L, pl, x, y + 1, z) < 0.02 && field(L, pl, x, y + 1.6, z) < 0.05 ? 1 : 2;
    }
    const inStone = (x, z) => Object.values(STONE).some((q) => x > q[0] - 0.4 && x < q[2] + 0.4 && z > q[1] - 0.4 && z < q[3] + 0.4);
    for (let kz = 0; kz < NZ; kz++) for (let kx = 0; kx < NX;) {
      const wall = (k) => { const i = kz * NX + k; if (open[i] !== 2) return false; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const p = kz + a, q = k + b; if (p >= 0 && q >= 0 && p < NZ && q < NX && open[p * NX + q] === 1) return true; } return false; };
      if (!wall(kx) || inStone((kx + 0.5) * C, (kz + 0.5) * C)) { kx++; continue; }
      let k2 = kx + 1; const t = top[kz * NX + kx]; while (k2 < NX && wall(k2) && top[kz * NX + k2] === t && !inStone((k2 + 0.5) * C, (kz + 0.5) * C)) k2++;
      w.addCollider(kx * C, -15, kz * C, k2 * C, t, (kz + 1) * C, { surf: 'stone' }); kx = k2;
    }
    for (let z = 0; z < D; z++) {
      let run = null; const end = (x) => { if (run) w.addCollider(run.x, run.c, z, x, run.t, z + 1, { surf: 'stone' }); run = null; };
      for (let x = 0; x < W; x++) {
        const i = (z * 2 + 1) * NX + x * 2 + 1; let c = null, t = 0;
        if ((open[i] === 1 || open[i - 1] === 1 || open[i - NX] === 1) && !inStone(x + 0.5, z + 0.5)) {
          const X = x + 0.5, Z = z + 0.5, L = near(X, Z, X, Z, 2.5), pl = L.map((r) => plan(r, X, Z)), q = roomAt(X, Z);
          let y = (q.y === null ? q.r.y : q.y) + 1.4; t = top[i] || q.r.y + q.r.h + 2; while (y < t && field(L, pl, X, y, Z) < 0) y += 0.25; c = Math.round(y * 4) / 4;
        }
        if (run && (c !== run.c || t !== run.t)) end(x);
        if (c !== null && !run && t > c) run = { x, c, t };
      }
      end(W);
    }
    return { open, NX, C };
  }

  // ---------------------------------------------------------------- the ground
  // hollows with water standing in them: [x, z, radius, how deep]
  const POOLS = [[21, 127.6, 2.2, 0.34], [51.5, 127.6, 2.6, 0.4], [79, 121, 1.9, 0.32], [55, 93, 3.4, 0.42], [24, 97.4, 2.6, 0.36], [49, 50.6, 3, 0.42], [86.5, 40, 2.6, 0.36], [16.5, 20.5, 3.2, 0.42]];
  function ground(w) {
    const g = T.grid(W, D, -14), nA = T.noise(311), hx = new Set();
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const X = x + 0.5, Z = z + 0.5, i = z * W + x, q = roomAt(X, Z);
      if (!q || q.s > 1.3 || q.y === null || Object.values(STONE).some((s) => X > s[0] && X < s[2] && Z > s[1] && Z < s[3])) { g.m[i] = 0; continue; }
      let h = 0; const soft = q.r.box ? 0 : 1;
      if (soft) {
        // (uneven, and rising to the rock at its sides: what has fallen from it)
        h += 0.13 * T.fbm(nA, X * 0.22, Z * 0.22, 2) + Math.max(0, Math.min(1.5, q.s + 1.3)) * 0.24;
        const c = q.r.id === 'chasm' ? Math.min(Math.abs(X - CHASM.x0), Math.abs(X - CHASM.x1)) : q.r.id === 'pit' ? Math.min(Math.abs(Z - PIT.z0), Math.abs(Z - PIT.z1)) : 9; if (c < 3) h *= Math.max(0, (c - 1) / 2);
        for (const s of Object.values(STONE)) { const e = Math.max(s[0] - X, X - s[2], s[1] - Z, Z - s[3]); if (e < 3) h *= Math.max(0, (e - 1) / 2); }
        for (const [px, pz, pr, dp] of POOLS) { const e = Math.hypot(X - px, Z - pz) / pr; if (e < 1) h -= dp * (1 - e * e); }
      }
      g.h[i] = q.y + h; hx.add(i);
    }
    T.build(w, g, { mk: 'floor', uv: 4, cliff: 1.2, tintSeed: 91, skirtMk: 'rock' });
    w.groundElse = () => 0;
    for (const [x, z, r, dp] of POOLS) {
      const y = -dp * 0.42, k = r * 0.95;
      w.visual('water', x - k, y - 0.02, z - k, x + k, y, z + k, { uv: 2.4, grad: false, skip: { bottom: true } });
    }
    return g;
  }

  // ---------------------------------------------------------------- pieces
  // a thing that moves as one, made of the world's own stuffs: fn(B) lays its boxes about (0, 0, 0); cols: [x0, y0, z0, x1, y1, z1, o] about
  // the same point. set(x, y, z) puts it somewhere, its boxes with it (along y only: the world's boxes are found by x and z)
  function mover(w, x, y, z, fn, cols) {
    const B = new w.batch.constructor(), g = new THREE.Group(), m = { g, x, y, z, w, cols: [], on: true };
    fn(B, g);
    for (const q of B.build(w.mats, g, true, null)) q.userData.mover = 1;
    g.position.set(x, y, z); w.deferred.push((grp) => grp.add(g));
    for (const [x0, y0, z0, x1, y1, z1, o] of cols || []) { const c = w.addCollider(x + x0, y + y0, z + z0, x + x1, y + y1, z + z1, o); c.navIgnore = true; m.cols.push({ c, y0, y1 }); if (o && o.bars) { c.bars = true; } }
    m.set = (ny) => { m.y = ny; g.position.y = ny; for (const q of m.cols) { q.c.y0 = ny + q.y0; q.c.y1 = ny + q.y1; } };
    m.solid = (on) => { for (const q of m.cols) q.c.alive = on; };
    return m;
  }
  // the miners' lift: a cage of iron and board on its rope, a lamp in its roof, a gate on one side (dx, dz) that is drawn up
  const CG = 1.75, CH = 2.9;
  function cage(w, x, z, dx, dz, y) {
    const bar = (B, a, b) => B.box('iron', Math.min(a[0], b[0]) - 0.028, Math.min(a[1], b[1]), Math.min(a[2], b[2]) - 0.028, Math.max(a[0], b[0]) + 0.028, Math.max(a[1], b[1]), Math.max(a[2], b[2]) + 0.028, { grad: false });
    const side = (B, sx, sz) => {
      const at = (t, yy) => (sx ? [sx * CG, yy, t] : [t, yy, sz * CG]);
      for (let t = -CG + 0.3; t < CG - 0.1; t += 0.29) bar(B, at(t, 0), at(t, CH));
      for (const yy of [0.1, 1.05, CH - 0.12]) { const a = at(-CG, yy), b = at(CG, yy + 0.07); bar(B, a, b); }
    };
    const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !(a === dx && b === dz)), cols = [[-CG, -0.22, -CG, CG, 0, CG, { surf: 'wood' }], [-CG, CH, -CG, CG, CH + 0.2, CG, { surf: 'wood' }]];
    for (const [a, b] of open) cols.push(a ? [a * CG - 0.05, 0, -CG, a * CG + 0.05, CH, CG, { surf: 'metal', bars: true }] : [-CG, 0, b * CG - 0.05, CG, CH, b * CG + 0.05, { surf: 'metal', bars: true }]);
    const m = mover(w, x, y, z, (B, g) => {
      for (let t = -CG; t < CG - 0.05; t += 0.35) B.box('wood', t + 0.012, -0.1, -CG, Math.min(CG, t + 0.338), 0, CG, { uv: 1.4, grad: false });
      for (const s of [-1, 1]) { B.box('iron', -CG - 0.06, -0.22, s * CG - 0.06, CG + 0.06, 0.02, s * CG + 0.06, { grad: false }); B.box('iron', s * CG - 0.06, -0.22, -CG, s * CG + 0.06, 0.02, CG, { grad: false }); B.box('iron', -CG - 0.06, CH, s * CG - 0.06, CG + 0.06, CH + 0.16, s * CG + 0.06, { grad: false }); B.box('iron', s * CG - 0.06, CH, -CG, s * CG + 0.06, CH + 0.16, CG, { grad: false }); }
      for (const a of [-1, 1]) for (const b of [-1, 1]) B.box('iron', a * CG - 0.07, -0.1, b * CG - 0.07, a * CG + 0.07, CH, b * CG + 0.07, { grad: false });
      for (let t = -CG; t < CG - 0.05; t += 0.5) B.box('woodDark', t + 0.02, CH + 0.04, -CG, Math.min(CG, t + 0.48), CH + 0.1, CG, { uv: 1.2, grad: false });
      for (const [a, b] of open) side(B, a, b);
      // (the yoke and the rope it hangs by)
      B.box('iron', -CG, CH + 0.16, -0.08, CG, CH + 0.3, 0.08, { grad: false }); for (const s of [-1, 1]) B.geo('iron', PG().box, Mx(s * CG * 0.5, CH + 0.85, 0, 0.07, 1.9, 0.07, 0, 0, s * 0.98)); B.box('iron', -0.12, CH + 1.2, -0.12, 0.12, CH + 1.5, 0.12, { grad: false });
      B.box('dark', -0.03, CH + 1.4, -0.03, 0.03, CH + 46, 0.03, { grad: false });
      // (the lamp)
      B.box('iron', -0.015, CH - 0.35, -0.015, 0.015, CH, 0.015, { grad: false }); B.box('iron', -0.13, CH - 0.4, -0.13, 0.13, CH - 0.36, 0.13, { grad: false }); B.box('iron', -0.13, CH - 0.7, -0.13, 0.13, CH - 0.67, 0.13, { grad: false }); B.box('glow', -0.08, CH - 0.66, -0.08, 0.08, CH - 0.41, 0.08, { grad: false });
    }, cols);
    w.addLight(x, y + CH - 0.55, z, { flame: 0.2, intensity: 7, range: 11, color: '#ffb468', prio: 2.4, emit: false }); m.light = w.lightSources[w.lightSources.length - 1];
    const set0 = m.set; m.set = (yy) => { set0(yy); m.light.pos.y = yy + CH - 0.55; };
    // (its gate, drawn up into the roof's height as it opens)
    m.gate = mover(w, x + dx * CG, y, z + dz * CG, (B) => { const L = CG - 0.1; for (let t = -L; t <= L + 0.01; t += (2 * L) / 11) B.box('iron', dx ? -0.025 : t - 0.022, 0.02, dx ? t - 0.022 : -0.025, dx ? 0.025 : t + 0.022, 2.6, dx ? t + 0.022 : 0.025, { grad: false }); for (const yy of [0.04, 0.9, 1.75, 2.55]) B.box('iron', dx ? -0.04 : -L, yy, dx ? -L : -0.04, dx ? 0.04 : L, yy + 0.07, dx ? L : 0.04, { grad: false }); }, [dx ? [-0.06, 0, -CG, 0.06, CH, CG, { surf: 'metal', bars: true }] : [-CG, 0, -0.06, CG, CH, 0.06, { surf: 'metal', bars: true }]]);
    m.gateK = 0; m.openGate = (k) => { m.gateK = k; m.gate.g.position.y = m.y + k * 2.45; m.gate.solid(k < 0.6); };
    const s1 = m.set; m.set = (yy) => { s1(yy); m.gate.set(yy); m.gate.g.position.y = yy + m.gateK * 2.45; };
    return m;
  }
  // the soldier's box: boards painted green, bound in iron, its lid on two hinges at the far side (open(k), k 0..1); in it cloth, a row of
  // magazines, two bombs
  function kitBox(w, x, z) {
    const G1 = [0.52, 0.6, 0.4], G2 = [0.44, 0.52, 0.34], hx = 0.46, hz = 0.78, top = 0.6, B = w.batch;
    const bx = (mk, x0, y0, z0, x1, y1, z1, t) => B.box(mk, x + x0, y0, z + z0, x + x1, y1, z + z1, { uv: 1.1, grad: false, tint: t });
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const y0 = 0.06 + k * 0.18, t = k % 2 ? G1 : G2; bx('wood', Math.min(s * hx, s * (hx - 0.05)), y0, -hz, Math.max(s * hx, s * (hx - 0.05)), y0 + 0.172, hz, t); bx('wood', -hx + 0.05, y0, Math.min(s * hz, s * (hz - 0.05)), hx - 0.05, y0 + 0.172, Math.max(s * hz, s * (hz - 0.05)), t); }
    bx('woodDark', -hx + 0.04, 0.05, -hz + 0.04, hx - 0.04, 0.1, hz - 0.04); for (const s of [-0.5, 0.5]) bx('woodDark', -hx, 0, s - 0.06, hx, 0.06, s + 0.06);
    for (const s of [-1, 1]) for (const q of [-1, 1]) bx('iron', s * hx - 0.03, 0.04, q * hz - 0.03, s * hx + 0.03, top, q * hz + 0.03);
    for (const s of [-1, 1]) { bx('iron', s * hx - 0.012 - (s < 0 ? 0.01 : 0), top - 0.07, -hz, s * hx + 0.012, top - 0.02, hz); bx('iron', -hx, top - 0.07, s * hz - 0.012, hx, top - 0.02, s * hz + 0.012); }
    for (const s of [-1, 1]) { bx('iron', -0.16, 0.34, s * hz - 0.02 + (s > 0 ? 0.01 : -0.03), 0.16, 0.38, s * hz + 0.03 + (s > 0 ? 0.01 : -0.03)); }
    // (in it)
    bx('cloth2', -hx + 0.05, 0.1, -hz + 0.05, hx - 0.05, 0.36, hz - 0.05, [0.5, 0.52, 0.4]);
    for (let k = 0; k < 5; k++) B.geo('iron', PG().box, Mx(x - 0.12, 0.43, z - 0.52 + k * 0.13, 0.3, 0.2, 0.05, 0, 0.05 * (k % 2 ? 1 : -1), 0.03), { tint: [0.6, 0.6, 0.62] });
    for (const s of [0, 1]) { B.geo('iron', PG().sph || PG().box, Mx(x + (s ? 0.14 : -0.16), 0.43, z + 0.42 + s * 0.12, 0.12, 0.14, 0.12), { tint: [0.5, 0.56, 0.4] }); B.geo('brass', PG().box, Mx(x + (s ? 0.14 : -0.16), 0.52, z + 0.42 + s * 0.12, 0.04, 0.06, 0.04)); }
    const lid = mover(w, x + hx, top + 0.01, z, (L) => {
      for (let k = 0; k < 4; k++) { const a = -2 * hx - 0.02 + k * (2 * hx + 0.02) / 4; L.box('wood', a, 0, -hz - 0.03, a + (2 * hx + 0.02) / 4 - 0.008, 0.055, hz + 0.03, { uv: 1.1, grad: false, tint: k % 2 ? G2 : G1 }); }
      for (const s of [-0.5, 0.5]) { L.box('iron', -2 * hx - 0.04, 0.05, s - 0.04, 0.02, 0.07, s + 0.04, { grad: false }); L.box('iron', -2 * hx - 0.05, -0.1, s - 0.04, -2 * hx - 0.025, 0.07, s + 0.04, { grad: false }); }
      L.box('iron', -2 * hx - 0.06, -0.13, -0.05, -2 * hx - 0.02, 0.02, 0.05, { grad: false });
    }, []);
    w.addCollider(x - hx, 0, z - hz, x + hx, top + 0.05, z + hz, { surf: 'wood' });
    lid.open = (k) => { lid.g.rotation.z = -1.95 * k; }; return lid;
  }
  // a grille across a way, let down in a frame of squared timber (or set in a wall of stone: frame false): it stops a walker, not a shot
  function bars(w, name, x, z, alongX, wd, h, o) {
    o = o || {};
    const hw = wd / 2, y = o.y || 0;
    if (o.frame !== false) {
      const b = (mk, u0, y0, u1, y1, t) => (alongX ? w.solid(mk, x + u0, y + y0, z - t, x + u1, y + y1, z + t, { uv: 1.2 }) : w.solid(mk, x - t, y + y0, z + u0, x + t, y + y1, z + u1, { uv: 1.2 }));
      b('woodDark', -hw - 0.42, 0, -hw, h + 0.1, 0.24); b('woodDark', hw, 0, hw + 0.42, h + 0.1, 0.24); b('woodDark', -hw - 0.7, h + 0.1, hw + 0.7, h + 0.55, 0.28);
      // (boarded up to the rock round it)
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const u = s * (hw + 0.42) + s * k * 0.34; b('wood', Math.min(u, u + s * 0.32), 0, Math.max(u, u + s * 0.32), h + 1.4 - k * 0.35, 0.07); }
      for (let k = 0; k < 7; k++) { const u = -hw - 0.4 + k * ((wd + 0.8) / 7); b('wood', u + 0.02, h + 0.55, u + (wd + 0.8) / 7 - 0.02, h + 1.5 + (k % 2) * 0.22, 0.07); }
    }
    const g = { name, x, z, alongX, wd, h, y, k: 0, open: false, w }, c = alongX ? w.addCollider(x - hw, y, z - 0.09, x + hw, y + h, z + 0.09, { surf: 'metal' }) : w.addCollider(x - 0.09, y, z - hw, x + 0.09, y + h, z + hw, { surf: 'metal' });
    c.bars = true; c.navBlock = true; g.col = c;
    w.deferred.push((grp) => { const pc = H.portcullis(w, wd, h); pc.position.set(x, y, z); if (!alongX) pc.rotation.y = Math.PI / 2; grp.add(pc); g.g = pc; if (g.open) pc.position.y = y + h - 0.35; });
    w.prologue.bars[name] = g; return g;
  }
  // a timber laid level: its grain runs along it (a box's own runs up and down)
  function timber(w, x0, y0, z0, x1, y1, z1, o) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, X = x1 - x0 > z1 - z0, s = 1 / ((o && o.uv) || 1.3), a = x0 * 0.37 + z0 * 0.71;
    for (let i = 0; i < p.count; i++) {
      const end = Math.abs(X ? n.getX(i) : n.getZ(i)) > 0.5, L = X ? p.getX(i) : p.getZ(i), c = end ? (X ? p.getZ(i) : p.getX(i)) : Math.abs(n.getY(i)) > 0.5 ? (X ? p.getZ(i) : p.getX(i)) : p.getY(i);
      u.setXY(i, c * s + a, (end ? p.getY(i) : L) * s + a);
    }
    w.batch.geo('woodDark', g, Mx((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 1, 1, 1));
    return w.addCollider(x0, y0, z0, x1, y1, z1, { surf: 'wood' });
  }
  // a lamp hung from a beam or a hook at (x, y, z)
  function lamp(w, x, y, z, o) {
    o = o || {};
    const L = o.len || 0.4;
    w.visual('iron', x - 0.012, y - L, z - 0.012, x + 0.012, y, z + 0.012, { grad: false });
    w.visual('iron', x - 0.12, y - L - 0.04, z - 0.12, x + 0.12, y - L, z + 0.12, { grad: false }); w.visual('iron', x - 0.12, y - L - 0.36, z - 0.12, x + 0.12, y - L - 0.32, z + 0.12, { grad: false });
    for (const a of [-1, 1]) for (const b of [-1, 1]) w.visual('iron', x + a * 0.105 - 0.012, y - L - 0.34, z + b * 0.105 - 0.012, x + a * 0.105 + 0.012, y - L, z + b * 0.105 + 0.012, { grad: false });
    w.visual('glow', x - 0.07, y - L - 0.31, z - 0.07, x + 0.07, y - L - 0.07, z + 0.07, { grad: false });
    w.addLight(x, y - L - 0.45, z, { flame: 0.22, intensity: o.i || 6, range: o.range || 11, color: o.col || '#ffc083', prio: o.prio || 1, emit: false });
    return w.lightSources[w.lightSources.length - 1];
  }
  // rails and sleepers along a line of points on the ground; the last piece may hang over a drop
  function rails(w, pts) {
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], dl = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(dl / 0.85)), ry = Math.atan2(bx - ax, bz - az);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = w.groundTop(x, z);
        for (const s of [-0.5, 0.5]) w.batch.geo('iron', PG().box, Mx(x + Math.cos(ry) * s, y + 0.07, z - Math.sin(ry) * s, 0.07, 0.08, dl / n + 0.03, 0, ry, 0), { tint: [0.8, 0.66, 0.56] });
        w.batch.geo('woodDark', PG().box, Mx(x, y + 0.02, z, 1.5, 0.07, 0.2, 0, ry + (hash3(k, i, 3) - 0.5) * 0.1, 0));
      }
    }
  }
  // two posts and the cap over them across a gallery at (x, z) that runs along (dx, dz)
  function sett(w, x, z, dx, dz, wd, h, o) {
    o = o || {};
    const nx = -dz, nz = dx, ry = Math.atan2(nx, nz), y = o.y || 0;
    for (const s of [-1, 1]) {
      const px = x + nx * s * (wd / 2 - 0.2), pz = z + nz * s * (wd / 2 - 0.2), lean = (hash3(Math.round(x * 3), s + 2, Math.round(z * 3)) - 0.5) * 0.1;
      w.batch.geo('woodDark', PG().box, Mx(px, y + h / 2, pz, 0.28, h + 0.1, 0.28, lean * nz, ry, lean));
      w.batch.geo('woodDark', PG().box, Mx(px - nx * s * 0.42, y + h - 0.42, pz - nz * s * 0.42, 0.16, 1.15, 0.16, 0, 0, 0).multiply(new THREE.Matrix4().makeRotationAxis(V(dx, 0, dz), s * 0.8)));
      w.addCollider(px - 0.16, y, pz - 0.16, px + 0.16, y + h, pz + 0.16, { surf: 'wood' });
    }
    w.batch.geo('woodDark', PG().box, Mx(x, y + h + 0.14, z, wd + 0.5, 0.3, 0.32, 0, ry - Math.PI / 2, 0));
    // (boards over the cap, against the roof)
    for (let k = -2; k <= 2; k++) w.batch.geo('wood', PG().box, Mx(x + nx * k * wd * 0.2, y + h + 0.33, z + nz * k * wd * 0.2, 0.34, 0.05, 1.7, 0, ry - Math.PI / 2, 0));
    if (o.lamp) lamp(w, x + nx * (o.lamp === 1 ? 0 : o.lamp) , y + h, z + nz * (o.lamp === 1 ? 0 : o.lamp), { i: o.i, prio: o.prio });
  }
  // a room of the vaults: walls a metre thick with the ways through them, a plinth and a string course, a floor of flags, a ceiling.
  // doors: [side, from, to, height]
  function stoneRoom(w, id, h, doors, o) {
    o = o || {};
    const [x0, z0, x1, z1] = STONE[id], S = { N: [], S: [], W: [], E: [] }; for (const d of doors) S[d[0]].push(d);
    const mk = o.mk || 'block';
    w.solid('cobble', x0 - 1, -0.6, z0 - 1, x1 + 1, 0, z1 + 1, { uv: 2.4, grad: false });
    if (o.roof !== false) w.solid(mk, x0 - 1, h, z0 - 1, x1 + 1, h + 0.8, z1 + 1, { uv: 3, grad: false });
    for (const sd of 'NSWE') {
      const ax = sd === 'N' || sd === 'S', a0 = (ax ? x0 : z0) - (ax ? 1 : 0), a1 = (ax ? x1 : z1) + (ax ? 1 : 0), c = sd === 'N' ? z0 : sd === 'S' ? z1 : sd === 'W' ? x0 : x1, out = sd === 'N' || sd === 'W' ? -1 : 1;
      const box = (m, u0, y0, u1, y1, t0, t1, solid, uv) => { const p = [c + out * t0, c + out * t1].sort((p1, q1) => p1 - q1), q = ax ? [u0, y0, p[0], u1, y1, p[1]] : [p[0], y0, u0, p[1], y1, u1]; if (u1 - u0 < 0.02 || y1 - y0 < 0.02) return; solid ? w.solid(m, ...q, { uv: uv || 2.6 }) : w.visual(m, ...q, { uv: uv || 1 }); };
      let u = a0; const L = S[sd].slice().sort((p1, q1) => p1[1] - q1[1]);
      for (const d of [...L, [sd, a1, a1, 0]]) {
        box(mk, u, 0, d[1], h, 0, 1, true);
        const e0 = Math.max(u, ax ? x0 : z0), e1 = Math.min(d[1], ax ? x1 : z1);
        box('trim', e0, 0, e1, 0.42, -0.12, 0, false); box('trim', e0, h - 1.05, e1, h - 0.8, -0.14, 0, false); box('trim', e0, h - 0.3, e1, h, -0.24, 0, false);
        if (d[2] > d[1]) { box(mk, d[1], d[3], d[2], h, 0, 1, true); box('trim', d[1] - 0.28, 0, d[1], d[3] + 0.28, -0.1, 1.08, false); box('trim', d[2], 0, d[2] + 0.28, d[3] + 0.28, -0.1, 1.08, false); box('trim', d[1], d[3], d[2], d[3] + 0.28, -0.1, 1.08, false); }
        u = d[2];
      }
    }
  }
  // round ribs over a room, across it, from pilasters
  function ribs(w, id, h, n, o) {
    const [x0, z0, x1, z1] = STONE[id], alongZ = !(o && o.x), len = alongZ ? z1 - z0 : x1 - x0, half = (alongZ ? x1 - x0 : z1 - z0) / 2, spr = o && o.spr ? o.spr : h - 2.2;
    for (let k = 0; k < n; k++) {
      const u = (alongZ ? z0 : x0) + len * (k + 0.5) / n, c = alongZ ? (x0 + x1) / 2 : (z0 + z1) / 2;
      for (const s of [-1, 1]) { const p = c + s * half, q0 = Math.min(p, p - s * 0.38), q1 = Math.max(p, p - s * 0.38); if (o && o.skip && o.skip(u, s)) continue; const b = (mk, y0, y1, g, uv) => (alongZ ? w.solid(mk, q0 - (s < 0 ? 0 : g), y0, u - 0.42 - g, q1 + (s < 0 ? g : 0), y1, u + 0.42 + g, { uv }) : w.solid(mk, u - 0.42 - g, y0, q0 - (s < 0 ? 0 : g), u + 0.42 + g, y1, q1 + (s < 0 ? g : 0), { uv })); b('block', 0, spr, 0, 2); b('trim', 0, 0.5, 0.08, 1); b('trim', spr - 0.34, spr, 0.1, 1); }
      if (G.GFX && G.GFX.archRib) { const m = new THREE.Matrix4(); if (!alongZ) m.makeRotationY(Math.PI / 2); m.setPosition(alongZ ? c : u, spr, alongZ ? u : c); w.batch.geo('trim', G.GFX.archRib(half, h - spr - 0.05, 0.42, 0.7, 20), m, { gradBase: -999 }); }
    }
  }

  // ---------------------------------------------------------------- what stands in it
  function dress(w, rng) {
    const X = w.prologue, L = LAYOUT, B = (x, y, z, sx, sy, sz, o) => T.boulder(w, x, y, z, sx, sy, sz, rng, o || {});
    // ---- the lift's shaft: corner posts, a ring of beams every few metres, boards here and there
    const sq = [8.75, 124.75, 15.25, 131.25];
    for (const x of [sq[0], sq[2]]) for (const z of [sq[1], sq[3]]) w.solid('woodDark', x - 0.2, 0, z - 0.2, x + 0.2, 34, z + 0.2, { uv: 1.2, grad: false });
    for (let y = 4.4; y < 33; y += 2.6) {
      for (const z of [sq[1], sq[3]]) timber(w, sq[0], y, z - 0.13, sq[2], y + 0.3, z + 0.13).noFire = true;
      for (const x of [sq[0], sq[2]]) timber(w, x - 0.13, y, sq[1], x + 0.13, y + 0.3, sq[3]).noFire = true;
      for (let k = 0; k < 9; k++) { const s = k % 4, t = rng.range(0.4, 5.6), a = s < 2; if (rng.chance(0.4)) continue; const z = s ? sq[3] + 0.16 : sq[1] - 0.2, x = s === 2 ? sq[0] - 0.2 : sq[2] + 0.16; if (a) w.visual('wood', sq[0] + t, y + 0.3, z, sq[0] + t + 0.4, y + 2.5, z + 0.05, { uv: 1.3, grad: false }); else w.visual('wood', x, y + 0.3, sq[1] + t, x + 0.05, y + 2.5, sq[1] + t + 0.4, { uv: 1.3, grad: false }); }
    }
    for (const [x, z, r] of [[9.6, 125.7, 0.5], [14.4, 130.6, 0.42]]) B(x, 0, z, r, r * 0.7, r, { collide: false });
    X.cageA = cage(w, L.cageA.x, L.cageA.z, 1, 0, 0);
    // ---- the first gallery: setts with lamps, rails out of the shaft, the way to the light
    for (const [x, z, l] of [[19, 127.75, 0], [24.5, 127.35, 1], [29.6, 127.05, 0]]) sett(w, x, z, 1, -0.06, 4.7, 3.3, { lamp: l, i: 5.6, prio: 1.6 });
    rails(w, [[16.2, 128], [24, 127.4], [32, 126.9], [41.1, 126.2]]);
    rails(w, [[47.2, 125.4], [54, 125], [59, 124.1]]);
    // ---- the chasm: the bridge that was; rails out over nothing; a lamp on the far side
    const cz = 126.2;
    for (const s of [-0.5, 0.5]) { w.batch.geo('iron', PG().box, Mx(42, 0.0, cz + s, 2, 0.08, 0.07, 0, 0, -0.1), { tint: [0.8, 0.66, 0.56] }); w.batch.geo('iron', PG().box, Mx(43.3, -0.42, cz + s, 1, 0.08, 0.07, 0, 0, -0.62), { tint: [0.8, 0.66, 0.56] }); w.batch.geo('iron', PG().box, Mx(46.3, 0.0, 125.5 + s, 1.6, 0.08, 0.07, 0, 0, 0.16), { tint: [0.8, 0.66, 0.56] }); }
    for (const [x, y, z, ry, rz, l] of [[41.5, -0.1, cz, 0.04, 0, 2.2], [42.1, -0.14, cz, -0.1, 0.05, 2], [46.2, -0.1, 125.5, 0.06, 0, 2.2]]) w.batch.geo('woodDark', PG().box, Mx(x, y, z, 0.3, 0.12, l, 0, ry, rz));
    for (const [x, z, h, rz] of [[43.4, 124.9, 11.5, 0.16], [43.6, 127.6, 9.8, -0.1], [45.2, 126.2, 8, 0.3]]) w.batch.geo('woodDark', PG().box, Mx(x, -13 + h / 2, z, 0.32, h, 0.32, rz * 0.4, 0.2, rz));
    LG.pitDark(w, CHASM.x0, CHASM.x1, 119.5, 133, { glow: '#6f8fb0' });
    lamp(w, 49.4, 3.6, 122.2, { len: 0.2, i: 13, range: 19, prio: 2 }); w.solid('woodDark', 49.28, 0, 121.6, 49.5, 3.75, 121.84, { uv: 1 }); w.visual('woodDark', 49.3, 3.6, 121.7, 49.48, 3.72, 122.4, { uv: 1 });
    // (and one on the near side, over the edge you leave)
    lamp(w, 40.3, 3.5, 122.7, { len: 0.2, i: 10, range: 15, prio: 1.9 }); w.solid('woodDark', 40.18, 0, 121.9, 40.4, 3.65, 122.14, { uv: 1 }); w.visual('woodDark', 40.2, 3.5, 122, 40.38, 3.62, 122.9, { uv: 1 });
    for (const [x, z, r] of [[39, 121.6, 0.9], [40, 131, 1.1], [48.4, 130, 0.9], [47.9, 120.8, 0.8], [36, 131, 1.2], [53, 129.6, 1]]) B(x, 0.05, z, r, r * 0.75, r * 1.1);
    // ---- what came down over the second gallery: rock on three beams, a gap under them for one bent low
    const lz = 123.1;
    X.low = { x0: 61.4, x1: 65.4, z: lz };
    for (const [x, dz] of [[61.6, 0.2], [63.3, -0.15], [65, 0.1]]) timber(w, x - 0.24, 1.32, lz - 3.6 + dz, x + 0.24, 1.78, lz + 3.6 + dz);
    w.addCollider(61.4, 1.36, lz - 3.8, 65.4, 5, lz + 3.8, { surf: 'stone', noGrapple: true });
    for (let k = 0; k < 26; k++) { const x = rng.range(61.5, 65.2), z = lz + rng.range(-3, 3), y = rng.range(1.9, 4), r = rng.range(0.55, 1.05); B(x, Math.max(y, 1.55 + r * 0.45), z, r, r * 0.75, r, { collide: false }); }
    for (const s of [-1, 1]) { w.batch.geo('woodDark', PG().box, Mx(62.3, 0.8, lz + s * 2.5, 0.28, 2.2, 0.28, 0.2 * s, 0.3, 0.5 * s)); B(63.8, 0.1, lz + s * 2.6, 0.7, 0.7, 0.8, {}); }
    // (beyond it, light: seen through the gap)
    sett(w, 57.6, 124.35, 1, -0.2, 4.9, 3.3, { lamp: 1, i: 6, prio: 1.6 });
    sett(w, 69.6, 121.9, 1, -0.2, 4.9, 3.3, { lamp: 1, i: 6.2, prio: 1.8 });
    // ---- the lamp's room: one who came before, their rifle by them; the vaults' wall behind the grille
    const gx = L.gun.x, gz = L.gun.z;
    P().bones(w, gx - 1.1, 0.03, gz + 0.5, rng); P().skull(w, gx - 1.5, 0.12, gz + 0.1, 0.7, 1);
    w.solid('woodDark', gx + 1.58, 0, gz + 0.5, gx + 1.8, 3.4, gz + 0.72, { uv: 1 }); w.visual('woodDark', gx - 0.1, 3.2, gz + 0.54, gx + 1.75, 3.36, gz + 0.68, { uv: 1 }); lamp(w, gx, 3.22, gz + 0.61, { len: 0.25, i: 15, range: 14, prio: 2.6, col: '#ffc88e' });
    P().crate(w, gx + 2.7, gz + 1.5, 0, rng, 0.9); P().crate(w, gx + 1.9, gz + 2.3, 0, rng, 0.7); P().barrel(w, gx - 1.2, gz + 4, 0, rng, false);
    // ---- the long vault: a shooting line
    stoneRoom(w, 'gallery', 6.8, [['S', 80, 84, 4.2], ['W', 86, 90, 3.8]]);
    ribs(w, 'gallery', 6.8, 5, { skip: (u, s) => s < 0 && u > 85 && u < 91 });
    bars(w, 'start', 82, 107.5, true, 4, 4.2, { frame: false });
    bars(w, 'gallery', 76.5, 88, false, 4, 3.8, { frame: false });
    w.solid('block', 77, 0, 83, 87, 1.5, 86, { uv: 2.4 }); w.visual('trim', 77, 1.5, 83, 87, 1.62, 86.1, { uv: 1 }); // (the dais at its far end)
    for (const x of [79, 85]) P().brazier(w, x, 1.62, 84, 0.9, true);
    P().sarcophagus(w, 84.6, 95.4, 0, false, rng); P().sarcophagus(w, 79.2, 100.2, 0, false, rng);
    P().torch(w, 77, 3, 103, 'px'); P().torch(w, 87, 3, 92.6, 'nx'); P().torch(w, 77, 3, 93.2, 'px'); P().candles(w, 86.4, 0, 101.2, rng, true);
    // ---- the hall of the first fight: timber and barrels, a great prop in its middle, lamps, a hole in the roof with the day in it
    bars(w, 'hall', 45.2, 90.3, false, 3.4, 3.2);
    sett(w, 70.6, 88, 1, 0, 4.9, 3.4, { lamp: 1, i: 5.6, prio: 1.6 });
    for (const [x, z] of [[58, 90.6], [54.4, 83.4]]) { w.solid('woodDark', x - 0.3, 0, z - 0.3, x + 0.3, 10.8, z + 0.3, { uv: 1.2 }); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) w.batch.geo('woodDark', PG().box, Mx(x + a * 1, 8.6, z + b * 1, 0.2, 2.8, 0.2, b * 0.75, 0, -a * 0.75)); lamp(w, x + 0.5, 4.1, z, { len: 0.3, i: 9, range: 14, prio: 1.8 }); }
    X.barrel = P().barrel(w, 53.6, 87.6, 0, rng, true);
    P().crate(w, 60.6, 84.2, 0, rng, 1); P().crate(w, 61.6, 84.9, 0, rng, 0.8); P().crate(w, 60.9, 84.4, 1, rng, 0.7); P().barricade(w, 63.2, 90.4, 0, false, rng);
    F._mine.cart(w, rng, 51, 0, 93.4, 0.5, false); rails(w, [[66, 90.6], [58, 93], [48, 93.4]]);
    // ---- the great one's hall: open ground, two broken pillars of the vaults standing in the rock
    P().pillarRound(w, 23.4, 87.2, 0, 4.4, 0.75, true, rng); P().pillarRound(w, 35.2, 96.6, 0, 3, 0.75, true, rng); P().brazier(w, 22, 0, 98, 1, true); P().brazier(w, 35.6, 0, 86.6, 1, true);
    P().rubble(w, 26, 0, 98.6, rng, 1.4); P().rubble(w, 33.4, 0, 98.8, rng, 1.2);
    bars(w, 'ogre', 27, 82.6, true, 2.6, 3);
    // ---- the narrow way: a blade left standing in a body
    for (const z of [80, 76, 72]) sett(w, 27, z, 0, 1, 3.7, 3, { lamp: z !== 76 ? 1 : 0, i: 5.6, prio: 1.7 });
    P().bones(w, 25.4, 0.03, 78, rng);
    // ---- the shaft that fell in: a beam over the far edge with the hook's ring, lit
    timber(w, 18.4, 10.6, 47.6, 35.6, 11.15, 48.15); w.solid('iron', 26.4, 10.4, 47.5, 27.6, 11.25, 48.25, { uv: 1 });
    X.hook = V(27, 10.2, 48.25);
    w.batch.geo('iron', new THREE.TorusGeometry(0.36, 0.06, 8, 20), Mx(27, 10.02, 48, 1, 1, 1));
    lamp(w, 24.6, 10.6, 48.4, { len: 0.5, i: 15, range: 20, prio: 2.4 }); lamp(w, 29.4, 10.6, 48.4, { len: 0.5, i: 15, range: 20, prio: 2.4 });
    LG.pitDark(w, 18.5, 35.5, PIT.z0, PIT.z1, { glow: '#6f8fb0' });
    for (const [x, z, h, rz] of [[21.5, 57, 13.5, 0.12], [31.6, 55, 12, -0.16], [27.6, 59, 9, 0.24]]) w.batch.geo('woodDark', PG().box, Mx(x, -13 + h / 2, z, 0.36, h, 0.36, rz * 0.5, 0.2, rz));
    P().web(w, 33.6, 3, 66.8, 0.6, 1.4);
    // ---- the ledge and the den under it
    lamp(w, 36.2, PIT.y + 4, 43.2, { len: 0.3, i: 7, prio: 1.6 });
    for (const [x, z, r] of [[52.4, 39.6, 1.2], [44, 53, 1], [54.6, 51.8, 0.9], [42, 39.4, 1.1]]) B(x, 0.05, z, r, r * 0.8, r);
    P().bones(w, 48, 0.03, 44, rng); P().bones(w, 45.4, 0.03, 48.4, rng); P().skull(w, 47.4, 0.1, 44.8, 2, 1);
    P().brazier(w, 53.8, 0, 42, 1, true); lamp(w, 56, 4.6, 45.4, { len: 0.3, i: 9, range: 13, prio: 1.7 }); w.solid('woodDark', 55.9, 0, 44.6, 56.1, 4.75, 44.8, { uv: 1 }); w.visual('woodDark', 55.92, 4.6, 44.7, 56.08, 4.72, 45.6, { uv: 1 });
    bars(w, 'drop', 57.4, 47.7, false, 3.2, 3);
    // ---- the miners' store: a chest of iron-bound timber with the soldier's kit, a table, shelves
    lamp(w, 67, 4.9, 50, { len: 0.7, i: 10, range: 13, prio: 2 }); X.kit = kitBox(w, L.crate.x, L.crate.z); timber(w, 61.6, 4.7, 49.8, 72.4, 5, 50.2);
    P().table(w, 65, 53.2, 0, true, rng); P().crate(w, 63.6, 46.8, 0, rng, 1); P().crate(w, 64.7, 46.4, 0, rng, 0.8); P().barrel(w, 70.8, 52.8, 0, rng, false); P().weaponRack(w, 67.4, 46, 0, true);
    // ---- the nest: a long cave, webs and bones; a grille at its far side
    sett(w, 76, 52.1, 1, 0.22, 4.9, 3.3, { lamp: 1, i: 5.6, prio: 1.6 });
    for (const [x, y, z, ry, s] of [[78.6, 4, 46, 1.2, 1.6], [89.8, 3.6, 41, -1.3, 1.7], [80, 5, 34, 1, 1.8]]) P().web(w, x, y, z, ry, s);
    P().bones(w, 82, 0.03, 38, rng); P().bones(w, 86, 0.03, 31, rng); P().skull(w, 85, 0.1, 37, 1, 1);
    for (const [x, z] of [[79.4, 40.4], [88.8, 47.6], [88.4, 31.4]]) P().brazier(w, x, 0, z, 0.9, true);
    for (const [x, z, r] of [[79, 47.6, 1.1], [89.4, 36.6, 1.2], [80, 24.6, 1.3], [88, 24.4, 1.1]]) B(x, 0.05, z, r, r * 0.8, r);
    bars(w, 'nest', 75.4, 28, false, 3.2, 3);
    // ---- the small vault: a chest, candles; a slab that lifts
    stoneRoom(w, 'vault', 5, [['E', 26.4, 29.6, 3.4], ['W', 26.4, 29.6, 3.4]]);
    ribs(w, 'vault', 5, 3, { x: 1, spr: 3 });
    X.chest = P().chest(w, L.chest.x, L.chest.z, 0, 0, 1);
    P().candles(w, 61, 0, 23.8, rng, true); P().candles(w, 68, 0, 23.8, rng, true); P().torch(w, 64.5, 2.7, 33, 'nz'); P().urn(w, 60, 32.2, 0, rng); P().urn(w, 69.2, 32.2, 0, rng);
    stoneRoom(w, 'link', 3.6, [['E', 26.4, 29.6, 3.4], ['W', 26.4, 29.6, 3.4]]);
    bars(w, 'vault', 58.5, 28, false, 3.2, 3.4, { frame: false });
    // ---- the great vault: bones in its walls, a nave of pillars, the gate at its end
    crypt(w, rng);
    // ---- the bottom of the deep shaft: the last one's ground, and the lift that comes for you
    X.cageB = cage(w, L.cageB.x, L.cageB.z, 0, 1, 30);
    for (const [x, z, r] of [[4.6, 11, 1.4], [20.6, 12, 1.3], [19.6, 22.6, 1], [5.4, 21.4, 1.1], [12, 6.4, 1.2]]) B(x, 0.05, z, r, r * 0.85, r);
    for (const [x, z] of [[4.4, 17], [20.6, 17.4], [8.6, 7.6], [17, 7.8]]) P().brazier(w, x, 0, z, 1, true);
    w.addLight(12.5, 12, 15, { flame: 0, intensity: 30, range: 28, color: '#a8bce0', prio: 2, emit: false });
    // ---- stones along the edge of each pool (the water's own edge is a straight one, cut by the ground's squares)
    for (const [x, z, r] of POOLS) for (let k = 0, n = Math.round(r * 6); k < n; k++) {
      const a = (k + rng.range(-0.35, 0.35)) / n * 6.283, d = r * rng.range(0.6, 0.86), q = rng.range(0.09, 0.27) * (rng.chance(0.15) ? 1.7 : 1), X1 = x + Math.cos(a) * d, Z1 = z + Math.sin(a) * d;
      if (w.groundTop(X1, Z1) > -5) B(X1, w.groundTop(X1, Z1) - q * 0.25, Z1, q * 1.5, q * 0.7, q * 1.2, { collide: false });
    }
    // ---- cold light from below in the two gaps: their edges stand out against it
    for (const [x, y, z, i, r] of [[44, -4, 123.4, 7, 13], [44, -4, 129, 7, 13], [23, -4, 57, 9, 16], [31.4, -4, 57, 9, 16]]) w.addLight(x, y, z, { flame: 0, intensity: i, range: r, color: '#86a4d4', prio: 1.5, emit: false });
    // ---- stones fallen at the foot of the rock, teeth hanging in the high places
    for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) {
      if (hash3(x, 9, z) > 0.2) continue;
      const q = roomAt(x + 0.5, z + 0.5); if (!q || q.r.box || q.y === null || q.s > -0.05 || q.s < -1.1 || q.r.r < 4 && q.s < -0.7) continue;
      const r = (0.16 + 0.3 * hash3(x, 5, z)) * (q.r.r > 5 ? 1.35 : 0.9); B(x + 0.5, w.groundTop(x + 0.5, z + 0.5) - r * 0.2, z + 0.5, r * 1.2, r * 0.8, r * 1.1, { collide: false });
    }
    for (const r of ROOMS) if (!r.box && r.h > 6 && r.h < 20) for (let k = 0; k < r.r * 1.6; k++) {
      const t = rng.next(), a = rng.range(0, 6.3), d = rng.range(0, r.r * 0.75), x = r.a[0] + (r.b[0] - r.a[0]) * t + Math.cos(a) * d, z = r.a[1] + (r.b[1] - r.a[1]) * t + Math.sin(a) * d, L2 = near(x, z, x, z, 2.5), pl = L2.map((q) => plan(q, x, z));
      if (HOLES.some((h) => Math.hypot(x - h.a[0], z - h.a[1]) < h.r + 1.2)) continue;
      let y = r.y + 3; while (y < r.y + r.h + 2 && field(L2, pl, x, y, z) < 0) y += 0.3;
      const ln = rng.range(0.7, 2.4), s = rng.range(0.28, 0.6) * (0.5 + ln * 0.3); if (y - ln < r.y + 3.4) continue;
      w.batch.geo('rock', PG().cone, Mx(x, y - ln / 2 + 0.3, z, s, ln, s, Math.PI + rng.range(-0.08, 0.08), rng.range(0, 6), 0), { tint: [0.8, 0.78, 0.74] });
    }
  }
  function crypt(w, rng) {
    const [x0, z0, x1, z1] = STONE.crypt, h = 12.4, gx = LAYOUT.gateX, X = w.prologue;
    stoneRoom(w, 'crypt', h, [['N', gx - 2.5, gx + 2.5, 6], ['E', 26.4, 28.9, 3.4]], { mk: 'wall' });
    const OS = F._crypt.ossuary;
    for (const y of [0.45, 3.85]) { OS(w, rng, z0 + 1, z1 - 1, x0, false, 1, y); OS(w, rng, z0 + 1, 25.6, x1, false, -1, y); OS(w, rng, x0 + 1, x1 - 1, z1, true, -1, y); OS(w, rng, x0 + 1, gx - 4.6, z0, true, 1, y); OS(w, rng, gx + 4.6, x1 - 1, z0, true, 1, y); }
    for (const x of [33.5, 46.5]) for (const z of [7, 14.5, 22]) { P().pillarRound(w, x, z, 0, 8.2, 0.7, false, rng); P().torch(w, x, 3, z + 0.72, 'pz'); }
    if (G.GFX && G.GFX.archRib) for (const z of [7, 14.5, 22]) { const rib = G.GFX.archRib(6.5, 3.7, 0.6, 0.9, 26), side = G.GFX.archRib(3.2, 3.2, 0.5, 0.8, 20); w.batch.geo('trim', rib, Mx(gx, 8.2, z, 1, 1, 1), { gradBase: -999 }); w.batch.geo('trim', side, Mx(30.2, 8.2, z, 1, 1, 1), { gradBase: -999 }); w.batch.geo('trim', side, Mx(50.3, 8.2, z, 1, 1, 1), { gradBase: -999 }); }
    P().chandelier(w, gx, 6.4, 14.5, h); P().sarcophagus(w, 30, 11, 0, true, rng); P().sarcophagus(w, 50.4, 18.4, 0, true, rng); P().sarcophagus(w, 30, 19, 0, true, rng);
    P().rug(w, gx, 14.2, 0, 3.2, 25.6, [0.42, 0.13, 0.09]);
    // the gate: the areas' own, its tunnel behind it (levelgen.js perimeter)
    H.gateFrame(w, gx, 0, 'N');
    const gx0 = gx - 2.5, gx1 = gx + 2.5, tz = -9;
    w.solid('block', gx0 - 2, 0, tz, gx0, 7, -1, { uv: 3 }); w.solid('block', gx1, 0, tz, gx1 + 2, 7, -1, { uv: 3 }); w.solid('block', gx0 - 2, 6, tz, gx1 + 2, 8, -1, { uv: 3 }); w.solid('floor', gx0, -1, tz, gx1, 0, -1, { uv: 3, grad: false }); w.solid('rock', gx0 - 2, -4, tz - 2, gx1 + 2, 8, tz, { uv: 4 });
    const ex = { idx: 0, x: gx, z: -1, gx0, gx1, open: false, openT: 0, portcullis: null, type: 'combat' };
    ex.col = w.addCollider(gx0, 0, -1, gx1, 6, 0.05, { surf: 'metal', tag: 'portcullis', bars: true });
    w.deferred.push((grp) => { const pc = H.portcullis(w, 5, 6); pc.position.set(gx, 0, -0.15); grp.add(pc); ex.portcullis = pc; const pm = new THREE.Mesh(new THREE.PlaneGeometry(5, 6), new THREE.MeshBasicMaterial({ map: G.Tex.spr.portal, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); pm.position.set(gx, 3, tz + 0.3); grp.add(pm); ex.glow = pm; });
    w.addLight(gx, 3, tz + 2, { flame: 0, intensity: 0, range: 18, color: '#ffc080', prio: 3, steady: true, exitLight: true, emit: false }); ex.light = w.lightSources[w.lightSources.length - 1]; ex.light.on = false;
    X.exit = ex;
  }

  PM.build = function () {
    const w = new G.World(W, D, 'prologue'), rng = new G.RNG(20261226), X = (w.prologue = { bars: {}, L: LAYOUT });
    w.indoor = true; w.field = 'prologue'; w.quiet = true; // (its gate is the scenes' own to open: not unstuck.js's, after ten seconds of a cleared area)
    w.spawn = { x: LAYOUT.cageA.x, y: 0, z: LAYOUT.cageA.z, yaw: -Math.PI / 2 };
    const log = PM.log ? performance.now() : 0;
    skin(w); faces(w); nights(w, new G.RNG(77)); const t1 = PM.log ? performance.now() : 0;
    X.map = rockBoxes(w); ground(w); const t2 = PM.log ? performance.now() : 0;
    dress(w, rng);
    w.exits = [X.exit]; w.triggers = []; w.buildNav();
    if (PM.log) { PM.log = { skin: Math.round(t1 - log), boxes: Math.round(t2 - t1), rest: Math.round(performance.now() - t2), tris: w.batch.g.rock.i.length / 3, cols: w.colliders.length }; }
    return w;
  };
})();
