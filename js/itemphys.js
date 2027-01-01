'use strict';
// How the things on the ground move (G.ItemPhys): a small rigid body of its own for each - a box, long for a long thing - that falls,
// turns, bounces, slides and comes to rest against the world as it stands (world.js colliders, terrain.js drawn ground).
//  - Steps of 1/120 s whatever the frame rate, and nothing drawn by lot once it is let go: the same start gives the same end on every
//    screen of a shared game (coop/sync.js sends the start, and where it came to rest).
//  - What it touches is found a step ahead (speculative contacts): a thin blade at 16 m/s does not pass through a floor.
//  - A box laid beside another of the same height has no side there: only faces, edges and corners open to the air are struck, so a
//    thing slides over a floor made of many slabs without catching on their joints.
//  - Come to rest it costs nothing. What holds it up is remembered: a carriage carries it along, a broken crate lets it fall.
//  - Fallen into the void or the lava, or come to rest where no hand reaches it, it goes back to the ground by where it was let go.
// The thing's look is not made here (js/groundlook.js): { group, half, mass, mat, float }, half the box round it, its thinnest side y.
(function () {
  const IP = (G.ItemPhys = {});
  const { abs, sqrt, min, max, hypot, floor, sin, cos, atan2, round, PI } = Math;
  const DT = 1 / 120, GRAV = 14, VMAX = 16, WMAX = 20, SLOP = 0.001, MAXC = 40;
  IP.DT = DT; IP.GRAV = GRAV;
  IP.MAX_LIVE = 48; // (more than this moving at once: the oldest are laid down where they are)
  // e: how much of a blow comes back, mu: how it grips, air: how the air holds it
  const MAT = {
    metal: { e: 0.3, mu: 0.45, air: 0.05 }, leather: { e: 0.1, mu: 0.7, air: 0.1 }, cloth: { e: 0.04, mu: 0.85, air: 0.7 }, glass: { e: 0.34, mu: 0.38, air: 0.05 },
    stone: { e: 0.2, mu: 0.6, air: 0.05 }, wood: { e: 0.28, mu: 0.5, air: 0.08 }, paper: { e: 0.05, mu: 0.6, air: 1.4 },
  };
  // what it lands on: [bounce, grip]
  const SURF = { ice: [1, 0.3], wood: [1.05, 1], metal: [1.15, 0.9], grass: [0.35, 1.25], dirt: [0.4, 1.2], veil: [0.6, 1] };
  const PLAIN = [1, 1], EARTH = [0.6, 1.15];

  // ------------------------------------------------------------------------------------------------ the body
  // o: { half {x,y,z}, mass, mat, float, grav, ball (never turns: a bead), light (a coin on its way to you: the void and the lava are left to
  // who made it), quiet, home {x,y,z} }
  IP.body = function (o) {
    const h = o.half, hx = max(0.006, h.x), hy = max(0.006, h.y), hz = max(0.006, h.z);
    // (turned as if no side were thinner than 7 cm: a sheet's spin about its own length would outrun the steps)
    const kx = max(hx, 0.035), ky = max(hy, 0.035), kz = max(hz, 0.035);
    const b = {
      hx, hy, hz, r: hypot(hx, hy, hz), x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0,
      ix: o.ball ? 0 : 3 / (ky * ky + kz * kz), iy: o.ball ? 0 : 3 / (kx * kx + kz * kz), iz: o.ball ? 0 : 3 / (kx * kx + ky * ky),
      mass: o.mass || 1, m: MAT[o.mat] || MAT.metal, mat: MAT[o.mat] ? o.mat : 'metal', float: !!o.float, g: (o.grav || GRAV) * G.gravK(), ball: !!o.ball, light: !!o.light, quiet: !!o.quiet,
      px: 0, py: 0, pz: 0, pa: 0, pb: 0, pc: 0, pd: 1, ex: hx, ey: hy, ez: hz,
      awake: true, acc: 0, n: 0, t: 0, tc: 0, still: 0, near: null, nextG: 0, gx: 0, gy: 0, gz: 0, grids: null, sup: null, inner: false,
      lvl: NaN, wd: 0, wet: false, adrift: false, hit: 0, backs: 0, tips: 0, tries: 0, home: o.home || null, rev: 0, fin: null, guest: false, alone: false, lost: 0, gr: null, belt: false, lift: null, pts: null,
      broad: !o.ball && hz > hx * 0.4 && hy < hz * 0.42, grip: 1, // (a coat of mail, a shield: it does not stay standing against a wall as a gun does)
    };
    // (the points of it felt for against uneven ground, besides its corners: along its length and across its breadth)
    const X = hx > 0.6 ? 7 : hx > 0.3 ? 5 : hx > 0.12 ? 3 : 2, Z = hz > 0.12 ? 3 : 2, P = [];
    for (let i = 0; i < X; i++) for (let j = 0; j < Z; j++) for (const s of [-1, 1]) if ((i && i < X - 1) || (j && j < Z - 1)) P.push(hx * (2 * i / (X - 1) - 1), hy * s, hz * (2 * j / (Z - 1) - 1));
    b.pts = P;
    return b;
  };
  IP.place = function (b, x, y, z) { b.x = b.px = x; b.y = b.py = y; b.z = b.pz = z; b.near = null; };
  IP.turn = function (b, x, y, z, w) { const l = hypot(x, y, z, w) || 1; b.qx = b.pa = x / l; b.qy = b.pb = y / l; b.qz = b.pc = z / l; b.qw = b.pd = w / l; axes(b); };
  // laid on its broad side, its length turned by a (about the upright)
  IP.flat = (b, a) => IP.turn(b, 0, sin(a / 2), 0, cos(a / 2));
  // the start (or any moment) of its way as numbers: where, how it lies, how fast, how it turns. Rounded, and taken so by the one who sends it too
  const r3 = (v) => round(v * 1000) / 1000, r4 = (v) => round(v * 10000) / 10000, r2 = (v) => round(v * 100) / 100;
  IP.state = (b) => [r3(b.x), r3(b.y), r3(b.z), r4(b.qx), r4(b.qy), r4(b.qz), r4(b.qw), r2(b.vx), r2(b.vy), r2(b.vz), r2(b.wx), r2(b.wy), r2(b.wz)];
  IP.setState = function (b, s) {
    IP.place(b, s[0], s[1], s[2]); IP.turn(b, s[3], s[4], s[5], s[6]);
    b.vx = s[7]; b.vy = s[8]; b.vz = s[9]; b.wx = s[10]; b.wy = s[11]; b.wz = s[12];
    wakeUp(b);
  };
  IP.isState = (s, n) => Array.isArray(s) && s.length === n && s.every((v) => Number.isFinite(v) && abs(v) < 5000) && hypot(s[3], s[4], s[5], s[6]) > 0.5;
  function wakeUp(b) { b.awake = true; b.still = 0; b.tips = b.tries = 0; b.tc = 0; b.t = 0; b.acc = 0; b.near = null; b.sup = null; b.adrift = false; b.fin = null; b.rev++; }
  IP.wake = wakeUp;

  // ------------------------------------------------------------------------------------------------ what is round it
  const Q = [];
  const entry = (c) => ({ c, x: c.x0, y: c.y1, z: c.z0, vx: 0, vy: 0, vz: 0, k: -1, seen: 0, open: 0 });
  // the drawn ground of one grid at (x, z): its height into GH, its slopes into GX, GZ; false where it has none (as terrain.js T.surf)
  let GH = 0, GX = 0, GZ = 0;
  function groundOf(g, x, z) {
    const W = g.hf.W, cx = floor(x - g.ox), cz = floor(z - g.oz);
    if (cx < 0 || cz < 0 || cx >= W || cz >= g.hf.D) return false;
    const i = cz * W + cx; if (!g.hf.m[i]) return false;
    const fx = x - g.ox - cx, fz = z - g.oz - cz, C = g.cc, a = C[i * 4], b = C[i * 4 + 1], c = C[i * 4 + 2], d = C[i * 4 + 3];
    if (g.cliff || abs(a - d) < abs(b - c)) {
      if (fz >= fx) { GX = d - c; GZ = c - a; } else { GX = b - a; GZ = d - b; }
      GH = a + fx * GX + fz * GZ;
    } else if (fx + fz <= 1) { GX = b - a; GZ = c - a; GH = a + fx * GX + fz * GZ; } else { GX = d - c; GZ = d - b; GH = d - (1 - fx) * GX - (1 - fz) * GZ; }
    return true;
  }
  const baseOf = (g) => (g.hf.base === undefined ? -1e9 : g.hf.base);
  // the drawn ground at (x, z) for something at height y (-Infinity: none)
  function groundH(grids, x, z, y) { let h = -Infinity; for (const g of grids) if (baseOf(g) < y + 0.3 && groundOf(g, x, z) && GH > h) h = GH; return h; }
  const NOGRID = [];
  // the solid things near it: every box a body of the player's is stopped by (the unseen ones over the walls too: what is out of a player's
  // reach is out of its). Left out: what holds only foes, and the lift chamber's veil for a thing let go inside it
  function gather(b, w) {
    const r = b.r + 0.5, old = b.near, L = [];
    b.gx = b.x; b.gy = b.y; b.gz = b.z; b.nextG = b.n + 30;
    Q.length = 0; w.query(b.x - r, b.y - r, b.z - r, b.x + r, b.y + r, b.z + r, Q);
    let grids = null;
    for (const c of Q) if (c.tg) { if (!grids) grids = [c.tg]; else if (!grids.includes(c.tg)) grids.push(c.tg); }
    b.grids = grids || NOGRID;
    // (a grid's column is its drawn ground; one that stands more than a step over the ground it is at is a wall)
    const h0 = grids ? groundH(grids, b.x, b.z, b.y) : 0;
    for (const c of Q) {
      if (c.enemyOnly || (c.arrVeil && b.inner)) continue;
      if (c.tg && !(c.y1 > h0 + 0.55)) continue;
      let e = null;
      if (old) for (const q of old) if (q.c === c) { e = q; break; }
      L.push(e || entry(c));
    }
    b.near = L;
    // the water it is over: its face, and how deep it is there
    b.lvl = NaN; b.wd = 0;
    waterAt(b, w, w.waterZones); waterAt(b, w, w.deepWater);
  }
  function waterAt(b, w, zones) {
    if (!zones) return;
    for (const z of zones) {
      if (!(b.x > z.x0 && b.x < z.x1 && b.z > z.z0 && b.z < z.z1)) continue;
      const y = z.y || 0; if (b.y < y - 12 || b.lvl >= y) continue;
      b.lvl = y; b.wd = y - max(w.floorBelow(b.x, y - 0.02, b.z), y - 20);
    }
  }
  const lavaIn = (l, x, y, z) => { if (l) for (const q of l) if (!q.decor && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && y <= (q.y || 0) + 0.12 && y > (q.y || 0) - 1.5) return true; return false; };
  const lavaAt = (w, x, y, z) => lavaIn(w.lavaZones, x, y, z) || lavaIn(w.hotZones, x, y, z);

  // ------------------------------------------------------------------------------------------------ contacts
  // R: the body's axes in the world (column j: R[j], R[3 + j], R[6 + j]); AR: their sizes
  const R = new Float64Array(9), AR = new Float64Array(9);
  function axes(b) {
    const x = b.qx, y = b.qy, z = b.qz, w = b.qw;
    R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y);
    R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x);
    R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y);
    for (let i = 0; i < 9; i++) AR[i] = abs(R[i]);
    b.ex = AR[0] * b.hx + AR[1] * b.hy + AR[2] * b.hz; b.ey = AR[3] * b.hx + AR[4] * b.hy + AR[5] * b.hz; b.ez = AR[6] * b.hx + AR[7] * b.hy + AR[8] * b.hz;
  }
  let nC = 0, STAMP = 0;
  const F = () => new Float64Array(MAXC);
  const NX = F(), NY = F(), NZ = F(), CX = F(), CY = F(), CZ = F(), CS = F(), CB = F(), CM = F(), CU = F(), CVX = F(), CVY = F(), CVZ = F(), CL = F(), CV0 = F();
  const TX = F(), TY = F(), TZ = F(), SX = F(), SY = F(), SZ = F(), L1 = F(), L2 = F();
  const NA = F(), NBx = F(), NCx = F(), TA = F(), TBx = F(), TCx = F(), SA = F(), SBx = F(), SCx = F(), KN = F(), KT = F(), KS = F();
  const CE = new Array(MAXC).fill(null);
  function contact(b, px, py, pz, nx, ny, nz, sep, e, sf) {
    if (nC >= MAXC) return;
    const i = nC++;
    NX[i] = nx; NY[i] = ny; NZ[i] = nz; CX[i] = px - b.x; CY[i] = py - b.y; CZ[i] = pz - b.z; CS[i] = sep; CE[i] = e; CB[i] = b.m.e * sf[0]; CM[i] = b.m.mu * sf[1] * b.grip;
    if (e) { CVX[i] = e.vx; CVY[i] = e.vy; CVZ[i] = e.vz; } else CVX[i] = CVY[i] = CVZ[i] = 0;
    CL[i] = L1[i] = L2[i] = 0;
  }
  // the uneven ground: its corners, and the deepest two of the points between them, against the triangle drawn under each
  function onGround(b, mar) {
    let d1 = 1e9, d2 = 1e9, i1 = -1, i2 = -1;
    for (const g of b.grids) {
      const lo = baseOf(g); if (b.y + 0.3 < lo) continue;
      for (let k = 0; k < 8; k++) {
        const lx = k & 1 ? b.hx : -b.hx, ly = k & 2 ? b.hy : -b.hy, lz = k & 4 ? b.hz : -b.hz;
        const x = b.x + R[0] * lx + R[1] * ly + R[2] * lz, y = b.y + R[3] * lx + R[4] * ly + R[5] * lz, z = b.z + R[6] * lx + R[7] * ly + R[8] * lz;
        if (!groundOf(g, x, z) || GH - y > 0.35) continue;
        const l = 1 / sqrt(1 + GX * GX + GZ * GZ), s = (y - GH) * l;
        if (s <= mar) contact(b, x, y, z, -GX * l, l, -GZ * l, s, null, EARTH);
      }
      const P = b.pts; d1 = d2 = 1e9; i1 = i2 = -1;
      for (let k = 0; k < P.length; k += 3) {
        const x = b.x + R[0] * P[k] + R[1] * P[k + 1] + R[2] * P[k + 2], y = b.y + R[3] * P[k] + R[4] * P[k + 1] + R[5] * P[k + 2], z = b.z + R[6] * P[k] + R[7] * P[k + 1] + R[8] * P[k + 2];
        if (y - mar > b.y + 0.6 || !groundOf(g, x, z) || GH - y > 0.35) continue;
        const s = (y - GH) / sqrt(1 + GX * GX + GZ * GZ);
        if (s > mar) continue;
        if (s < d1) { d2 = d1; i2 = i1; d1 = s; i1 = k; } else if (s < d2) { d2 = s; i2 = k; }
      }
      for (const k of [i1, i2]) {
        if (k < 0) continue;
        const x = b.x + R[0] * P[k] + R[1] * P[k + 1] + R[2] * P[k + 2], y = b.y + R[3] * P[k] + R[4] * P[k + 1] + R[5] * P[k + 2], z = b.z + R[6] * P[k] + R[7] * P[k + 1] + R[8] * P[k + 2];
        groundOf(g, x, z); const l = 1 / sqrt(1 + GX * GX + GZ * GZ);
        contact(b, x, y, z, -GX * l, l, -GZ * l, (y - GH) * l, null, EARTH);
      }
    }
  }
  // is the side of e's box that faces sg along axis i open to the air where the body is? Five points a hair off it, over the part of it
  // that lies by the body: every one of them inside another box, or under the ground, and it is no side at all (a joint between slabs)
  const LO = new Float64Array(3), HI = new Float64Array(3), PT = new Float64Array(3);
  const FU = [0.5, 0, 1, 0, 1], FV = [0.5, 0, 0, 1, 1];
  function sideOpen(b, e, i, sg) {
    const bit = 1 << (i * 2 + (sg > 0 ? 1 : 0));
    if (e.k !== STAMP) { e.k = STAMP; e.seen = e.open = 0; }
    if (e.seen & bit) return (e.open & bit) !== 0;
    e.seen |= bit;
    const c = e.c;
    LO[0] = c.x0; LO[1] = c.y0; LO[2] = c.z0; HI[0] = c.x1; HI[1] = c.y1; HI[2] = c.z1;
    const u = (i + 1) % 3, v = (i + 2) % 3;
    const bu = u === 0 ? b.x : u === 1 ? b.y : b.z, bv = v === 0 ? b.x : v === 1 ? b.y : b.z, eu = (u === 0 ? b.ex : u === 1 ? b.ey : b.ez) + 0.01, ev = (v === 0 ? b.ex : v === 1 ? b.ey : b.ez) + 0.01;
    const iu = min(0.004, (HI[u] - LO[u]) * 0.4), iv = min(0.004, (HI[v] - LO[v]) * 0.4);
    const u0 = min(max(bu - eu, LO[u] + iu), HI[u] - iu), u1 = max(min(bu + eu, HI[u] - iu), LO[u] + iu);
    const v0 = min(max(bv - ev, LO[v] + iv), HI[v] - iv), v1 = max(min(bv + ev, HI[v] - iv), LO[v] + iv);
    const at = sg > 0 ? HI[i] + 0.004 : LO[i] - 0.004;
    for (let k = 0; k < 5; k++) {
      PT[i] = at; PT[u] = u0 + (u1 - u0) * FU[k]; PT[v] = v0 + (v1 - v0) * FV[k];
      let hid = false;
      for (const q of b.near) { const d = q.c; if (q !== e && d.alive && PT[0] >= d.x0 && PT[0] <= d.x1 && PT[1] >= d.y0 && PT[1] <= d.y1 && PT[2] >= d.z0 && PT[2] <= d.z1) { hid = true; break; } }
      if (!hid && b.grids.length) for (const g of b.grids) if (baseOf(g) < PT[1] && groundOf(g, PT[0], PT[2]) && GH > PT[1]) { hid = true; break; }
      if (!hid) { e.open |= bit; return true; }
    }
    return false;
  }
  // the 15 ways two boxes may lie apart: each one's gap, its direction (from the world's box to the body)
  const S = new Float64Array(15), AX = new Float64Array(15), AY = new Float64Array(15), AZ = new Float64Array(15);
  const BIAS = [0.002, 0.002, 0.002, 0, 0, 0, -0.004, -0.004, -0.004, -0.004, -0.004, -0.004, -0.004, -0.004, -0.004];
  // the gaps between the body and the box (x0..z1); false as soon as one is over lim
  function gaps(b, x0, y0, z0, x1, y1, z1, lim) {
    const ax = (x1 - x0) / 2, ay = (y1 - y0) / 2, az = (z1 - z0) / 2, dx = b.x - (x0 + x1) / 2, dy = b.y - (y0 + y1) / 2, dz = b.z - (z0 + z1) / 2;
    if ((S[0] = abs(dx) - ax - b.ex) > lim || (S[1] = abs(dy) - ay - b.ey) > lim || (S[2] = abs(dz) - az - b.ez) > lim) return false;
    AX[0] = dx < 0 ? -1 : 1; AY[0] = AZ[0] = 0; AY[1] = dy < 0 ? -1 : 1; AX[1] = AZ[1] = 0; AZ[2] = dz < 0 ? -1 : 1; AX[2] = AY[2] = 0;
    for (let j = 0; j < 3; j++) {
      const t = dx * R[j] + dy * R[3 + j] + dz * R[6 + j], s = t < 0 ? -1 : 1, h = j === 0 ? b.hx : j === 1 ? b.hy : b.hz;
      if ((S[3 + j] = abs(t) - h - ax * AR[j] - ay * AR[3 + j] - az * AR[6 + j]) > lim) return false;
      AX[3 + j] = s * R[j]; AY[3 + j] = s * R[3 + j]; AZ[3 + j] = s * R[6 + j];
    }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const k = 6 + i * 3 + j, rx = R[j], ry = R[3 + j], rz = R[6 + j];
      const lx = i === 0 ? 0 : i === 1 ? rz : -ry, ly = i === 0 ? -rz : i === 1 ? 0 : rx, lz = i === 0 ? ry : i === 1 ? -rx : 0;
      const l2 = lx * lx + ly * ly + lz * lz;
      if (l2 < 1e-3) { S[k] = -1e9; continue; }
      const il = 1 / sqrt(l2), t = (dx * lx + dy * ly + dz * lz) * il, j1 = (j + 1) % 3, j2 = (j + 2) % 3, h1 = j1 === 0 ? b.hx : j1 === 1 ? b.hy : b.hz, h2 = j2 === 0 ? b.hx : j2 === 1 ? b.hy : b.hz;
      const s = abs(t) - (ax * abs(lx) + ay * abs(ly) + az * abs(lz) + h1 * AR[i * 3 + j2] + h2 * AR[i * 3 + j1]) * il;
      if (s > lim) return false;
      const sg = t < 0 ? -il : il; S[k] = s; AX[k] = lx * sg; AY[k] = ly * sg; AZ[k] = lz * sg;
    }
    return true;
  }
  // a face cut to the other's sides
  let nP = 0, PP = new Float64Array(48), PO = new Float64Array(48);
  function cut(nx, ny, nz, d) {
    let m = 0;
    for (let i = 0; i < nP; i++) {
      const a = i * 3, c = ((i + 1) % nP) * 3, da = nx * PP[a] + ny * PP[a + 1] + nz * PP[a + 2] - d, dc = nx * PP[c] + ny * PP[c + 1] + nz * PP[c + 2] - d;
      if (da <= 0) { PO[m * 3] = PP[a]; PO[m * 3 + 1] = PP[a + 1]; PO[m * 3 + 2] = PP[a + 2]; m++; }
      if ((da < 0 && dc > 0) || (da > 0 && dc < 0)) { const t = da / (da - dc); PO[m * 3] = PP[a] + (PP[c] - PP[a]) * t; PO[m * 3 + 1] = PP[a + 1] + (PP[c + 1] - PP[a + 1]) * t; PO[m * 3 + 2] = PP[a + 2] + (PP[c + 2] - PP[a + 2]) * t; m++; }
    }
    const q = PP; PP = PO; PO = q; nP = m;
  }
  const PS = new Float64Array(16), PK = new Uint8Array(16);
  // the points of the cut face within mar go in as contacts: four at most, the deepest and those that spread widest
  function keep(b, nx, ny, nz, mar, e, sf) {
    let n = 0;
    for (let i = 0; i < nP; i++) { PK[i] = PS[i] <= mar ? 1 : 0; n += PK[i]; }
    if (!n) return;
    if (n <= 4) { for (let i = 0; i < nP; i++) if (PK[i]) contact(b, PP[i * 3], PP[i * 3 + 1], PP[i * 3 + 2], nx, ny, nz, PS[i], e, sf); return; }
    let a = -1, c = -1, d = -1, f = -1, m = 1e9;
    for (let i = 0; i < nP; i++) if (PK[i] && PS[i] < m) { m = PS[i]; a = i; }
    m = -1; for (let i = 0; i < nP; i++) if (PK[i]) { const q = (PP[i * 3] - PP[a * 3]) ** 2 + (PP[i * 3 + 1] - PP[a * 3 + 1]) ** 2 + (PP[i * 3 + 2] - PP[a * 3 + 2]) ** 2; if (q > m) { m = q; c = i; } }
    const ex = PP[c * 3] - PP[a * 3], ey = PP[c * 3 + 1] - PP[a * 3 + 1], ez = PP[c * 3 + 2] - PP[a * 3 + 2];
    let mx = 1e-9, mn = -1e-9;
    for (let i = 0; i < nP; i++) if (PK[i] && i !== a && i !== c) {
      const qx = PP[i * 3] - PP[a * 3], qy = PP[i * 3 + 1] - PP[a * 3 + 1], qz = PP[i * 3 + 2] - PP[a * 3 + 2];
      const s = (ey * qz - ez * qy) * nx + (ez * qx - ex * qz) * ny + (ex * qy - ey * qx) * nz;
      if (s > mx) { mx = s; d = i; } if (s < mn) { mn = s; f = i; }
    }
    for (const i of [a, c, d, f]) if (i >= 0) contact(b, PP[i * 3], PP[i * 3 + 1], PP[i * 3 + 2], nx, ny, nz, PS[i], e, sf);
  }
  const put = (x, y, z) => { PP[nP * 3] = x; PP[nP * 3 + 1] = y; PP[nP * 3 + 2] = z; nP++; };
  function onBox(b, e, mar, rem) {
    const c = e.c; if (!c.alive) return;
    // (one on the move: where it is at this step, not at the frame's end)
    const ox = -e.vx * rem, oy = -e.vy * rem, oz = -e.vz * rem, x0 = c.x0 + ox, y0 = c.y0 + oy, z0 = c.z0 + oz, x1 = c.x1 + ox, y1 = c.y1 + oy, z1 = c.z1 + oz;
    if (!gaps(b, x0, y0, z0, x1, y1, z1, mar)) return;
    const sf = SURF[c.surf] || PLAIN;
    let least = -1e9; for (let i = 0; i < 15; i++) if (S[i] > least) least = S[i];
    for (let tries = 0; tries < 12; tries++) {
      let k = -1, best = -1e8;
      for (let i = 0; i < 15; i++) if (S[i] + BIAS[i] > best) { best = S[i] + BIAS[i]; k = i; }
      if (k < 0) return;
      const nx = AX[k], ny = AY[k], nz = AZ[k];
      if ((abs(nx) > 0.15 && !sideOpen(b, e, 0, nx)) || (abs(ny) > 0.15 && !sideOpen(b, e, 1, ny)) || (abs(nz) > 0.15 && !sideOpen(b, e, 2, nz))) { S[k] = -1e9; continue; }
      // (all its near sides are joints: the box beside it is the one it lies on)
      if (S[k] < -0.04 && S[k] < least - 0.03) return;
      if (k < 3) {
        // a side of the world's box, and the body's side that faces it most
        const d0 = nx * R[0] + ny * R[3] + nz * R[6], d1 = nx * R[1] + ny * R[4] + nz * R[7], d2 = nx * R[2] + ny * R[5] + nz * R[8], a0 = abs(d0), a1 = abs(d1), a2 = abs(d2);
        const j = a1 >= a0 - 0.02 && a1 >= a2 - 0.02 ? 1 : a0 >= a2 ? 0 : 2, dj = j === 0 ? d0 : j === 1 ? d1 : d2, s = dj > 0 ? -1 : 1, p = (j + 1) % 3, q = (j + 2) % 3;
        const h = (i) => (i === 0 ? b.hx : i === 1 ? b.hy : b.hz), hj = h(j) * s, hp = h(p), hq = h(q);
        const fx = b.x + R[j] * hj, fy = b.y + R[3 + j] * hj, fz = b.z + R[6 + j] * hj;
        nP = 0;
        for (let t = 0; t < 4; t++) { const u = (t === 0 || t === 3 ? -1 : 1) * hp, v = (t < 2 ? -1 : 1) * hq; put(fx + R[p] * u + R[q] * v, fy + R[3 + p] * u + R[3 + q] * v, fz + R[6 + p] * u + R[6 + q] * v); }
        if (k !== 0) { cut(1, 0, 0, x1 + 0.001); cut(-1, 0, 0, -x0 + 0.001); }
        if (k !== 1) { cut(0, 1, 0, y1 + 0.001); cut(0, -1, 0, -y0 + 0.001); }
        if (k !== 2) { cut(0, 0, 1, z1 + 0.001); cut(0, 0, -1, -z0 + 0.001); }
        const pl = k === 0 ? (nx > 0 ? x1 : -x0) : k === 1 ? (ny > 0 ? y1 : -y0) : nz > 0 ? z1 : -z0;
        for (let t = 0; t < nP; t++) PS[t] = PP[t * 3] * nx + PP[t * 3 + 1] * ny + PP[t * 3 + 2] * nz - pl;
        keep(b, nx, ny, nz, mar, e, sf);
      } else if (k < 6) {
        // a side of the body, and the world's side that faces it most
        const j = k - 3, h = (i) => (i === 0 ? b.hx : i === 1 ? b.hy : b.hz), ax = abs(nx), ay = abs(ny), az = abs(nz), i = ay >= ax && ay >= az ? 1 : ax >= az ? 0 : 2;
        nP = 0;
        if (i === 0) { const x = nx > 0 ? x1 : x0; put(x, y0, z0); put(x, y1, z0); put(x, y1, z1); put(x, y0, z1); } else if (i === 1) { const y = ny > 0 ? y1 : y0; put(x0, y, z0); put(x1, y, z0); put(x1, y, z1); put(x0, y, z1); } else { const z = nz > 0 ? z1 : z0; put(x0, y0, z); put(x1, y0, z); put(x1, y1, z); put(x0, y1, z); }
        for (let t = 0; t < 3; t++) if (t !== j) { const d = b.x * R[t] + b.y * R[3 + t] + b.z * R[6 + t], H = h(t) + 0.001; cut(R[t], R[3 + t], R[6 + t], d + H); cut(-R[t], -R[3 + t], -R[6 + t], H - d); }
        const pl = b.x * nx + b.y * ny + b.z * nz - h(j);
        for (let t = 0; t < nP; t++) PS[t] = pl - (PP[t * 3] * nx + PP[t * 3 + 1] * ny + PP[t * 3 + 2] * nz);
        keep(b, nx, ny, nz, mar, e, sf);
      } else {
        // two edges crossing: the point where they come nearest
        const i = ((k - 6) / 3) | 0, j = (k - 6) % 3, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
        const px = i === 0 ? cx : nx > 0 ? x1 : x0, py = i === 1 ? cy : ny > 0 ? y1 : y0, pz = i === 2 ? cz : nz > 0 ? z1 : z0;
        let qx = b.x, qy = b.y, qz = b.z;
        for (let t = 0; t < 3; t++) if (t !== j) { const h = t === 0 ? b.hx : t === 1 ? b.hy : b.hz, s = nx * R[t] + ny * R[3 + t] + nz * R[6 + t] > 0 ? -h : h; qx += R[t] * s; qy += R[3 + t] * s; qz += R[6 + t] * s; }
        const vx = R[j], vy = R[3 + j], vz = R[6 + j], uv = i === 0 ? vx : i === 1 ? vy : vz, dx = qx - px, dy = qy - py, dz = qz - pz, ud = i === 0 ? dx : i === 1 ? dy : dz, vd = vx * dx + vy * dy + vz * dz, den = 1 - uv * uv;
        const ta = (ud - uv * vd) / den, tb = (uv * ud - vd) / den, ha = i === 0 ? x1 - cx : i === 1 ? y1 - cy : z1 - cz, hb = j === 0 ? b.hx : j === 1 ? b.hy : b.hz;
        if (abs(ta) > ha + 0.005 || abs(tb) > hb + 0.005) { S[k] = -1e9; continue; }
        contact(b, qx + vx * tb, qy + vy * tb, qz + vz * tb, nx, ny, nz, S[k], e, sf);
      }
      return;
    }
  }
  function touch(b, w, mar, rem) {
    nC = 0; STAMP++;
    if (b.grids.length) onGround(b, mar);
    for (const e of b.near) onBox(b, e, mar, rem);
    // (a belt under it carries it on)
    b.belt = false; b.lift = null;
    if (w.belts && w.belts.length) for (const q of w.belts) if (b.x > q.x0 && b.x < q.x1 && b.z > q.z0 && b.z < q.z1 && abs(b.y - b.ey - q.y) < (q.dy ? 0.32 : 0.15)) { b.belt = true; if (q.dy > 0) b.lift = q; for (let i = 0; i < nC; i++) if (NY[i] > 0.6) { CVX[i] += q.dx * q.sp; CVY[i] += (q.dy || 0) * q.sp; CVZ[i] += q.dz * q.sp; } }
  }

  // ------------------------------------------------------------------------------------------------ a step
  // the world's inverse inertia (per unit of mass): six numbers
  let J0 = 0, J1 = 0, J2 = 0, J3 = 0, J4 = 0, J5 = 0;
  function inertia(b) {
    const a = b.ix, c = b.iy, d = b.iz;
    J0 = R[0] * R[0] * a + R[1] * R[1] * c + R[2] * R[2] * d; J1 = R[0] * R[3] * a + R[1] * R[4] * c + R[2] * R[5] * d; J2 = R[0] * R[6] * a + R[1] * R[7] * c + R[2] * R[8] * d;
    J3 = R[3] * R[3] * a + R[4] * R[4] * c + R[5] * R[5] * d; J4 = R[3] * R[6] * a + R[4] * R[7] * c + R[5] * R[8] * d; J5 = R[6] * R[6] * a + R[7] * R[7] * c + R[8] * R[8] * d;
  }
  // r x n turned by it into (A, B, C)[i]; returns the point's give along n
  function arm(i, nx, ny, nz, A, B, C) {
    const x = CY[i] * nz - CZ[i] * ny, y = CZ[i] * nx - CX[i] * nz, z = CX[i] * ny - CY[i] * nx;
    A[i] = J0 * x + J1 * y + J2 * z; B[i] = J1 * x + J3 * y + J4 * z; C[i] = J2 * x + J4 * y + J5 * z;
    return 1 / (1 + x * A[i] + y * B[i] + z * C[i]);
  }
  const relX = (b, i) => b.vx + b.wy * CZ[i] - b.wz * CY[i] - CVX[i], relY = (b, i) => b.vy + b.wz * CX[i] - b.wx * CZ[i] - CVY[i], relZ = (b, i) => b.vz + b.wx * CY[i] - b.wy * CX[i] - CVZ[i];
  function solve(b) {
    inertia(b);
    for (let i = 0; i < nC; i++) {
      const nx = NX[i], ny = NY[i], nz = NZ[i];
      if (abs(nx) > 0.6) { const l = 1 / hypot(nx, ny); TX[i] = ny * l; TY[i] = -nx * l; TZ[i] = 0; } else { const l = 1 / hypot(ny, nz); TX[i] = 0; TY[i] = nz * l; TZ[i] = -ny * l; }
      SX[i] = ny * TZ[i] - nz * TY[i]; SY[i] = nz * TX[i] - nx * TZ[i]; SZ[i] = nx * TY[i] - ny * TX[i];
      KN[i] = arm(i, nx, ny, nz, NA, NBx, NCx); KT[i] = arm(i, TX[i], TY[i], TZ[i], TA, TBx, TCx); KS[i] = arm(i, SX[i], SY[i], SZ[i], SA, SBx, SCx);
      CV0[i] = relX(b, i) * nx + relY(b, i) * ny + relZ(b, i) * nz;
      CU[i] = CS[i] > 0 ? -CS[i] / DT : 0;
    }
    for (let it = 0; it < 10; it++) for (let i = 0; i < nC; i++) {
      const nx = NX[i], ny = NY[i], nz = NZ[i];
      let vn = relX(b, i) * nx + relY(b, i) * ny + relZ(b, i) * nz, l = CL[i] + (CU[i] - vn) * KN[i]; if (l < 0) l = 0;
      let d = l - CL[i]; CL[i] = l;
      if (d) { b.vx += nx * d; b.vy += ny * d; b.vz += nz * d; b.wx += NA[i] * d; b.wy += NBx[i] * d; b.wz += NCx[i] * d; }
      const lim = CM[i] * l;
      vn = relX(b, i) * TX[i] + relY(b, i) * TY[i] + relZ(b, i) * TZ[i]; l = L1[i] - vn * KT[i]; l = l > lim ? lim : l < -lim ? -lim : l; d = l - L1[i]; L1[i] = l;
      if (d) { b.vx += TX[i] * d; b.vy += TY[i] * d; b.vz += TZ[i] * d; b.wx += TA[i] * d; b.wy += TBx[i] * d; b.wz += TCx[i] * d; }
      vn = relX(b, i) * SX[i] + relY(b, i) * SY[i] + relZ(b, i) * SZ[i]; l = L2[i] - vn * KS[i]; l = l > lim ? lim : l < -lim ? -lim : l; d = l - L2[i]; L2[i] = l;
      if (d) { b.vx += SX[i] * d; b.vy += SY[i] * d; b.vz += SZ[i] * d; b.wx += SA[i] * d; b.wy += SBx[i] * d; b.wz += SCx[i] * d; }
    }
  }
  // (what struck hard enough is thrown back: after the step that brings it to the surface, not before)
  function bounce(b) {
    let top = 0;
    for (let it = 0; it < 2; it++) for (let i = 0; i < nC; i++) {
      if (CL[i] <= 0 || CV0[i] > -0.7) continue;
      if (-CV0[i] > top) top = -CV0[i];
      const nx = NX[i], ny = NY[i], nz = NZ[i], vn = relX(b, i) * nx + relY(b, i) * ny + relZ(b, i) * nz, d = (-CV0[i] * CB[i] - vn) * KN[i];
      if (d > 0 && b.t < 2.3) { b.vx += nx * d; b.vy += ny * d; b.vz += nz * d; b.wx += NA[i] * d; b.wy += NBx[i] * d; b.wz += NCx[i] * d; }
    }
    if (top > b.hit) b.hit = top;
  }
  function step(b, w, rem) {
    b.n++; b.t += DT;
    if (!b.near || b.n >= b.nextG || abs(b.x - b.gx) > 0.3 || abs(b.y - b.gy) > 0.3 || abs(b.z - b.gz) > 0.3) gather(b, w);
    b.vy -= b.g * DT;
    { const k = 1 - b.m.air * DT; b.vx *= k; b.vy *= k; b.vz *= k; const s = 1 - 0.25 * DT; b.wx *= s; b.wy *= s; b.wz *= s; }
    axes(b);
    if (b.lvl === b.lvl) swim(b, w);
    if (b.gr && !b.quiet && b.tc > 0 && b.tc < 1.7 && (b.n & 3) === 0) part(b);
    const sp = sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz), om = sqrt(b.wx * b.wx + b.wy * b.wy + b.wz * b.wz);
    touch(b, w, (sp + om * b.r) * DT * 1.15 + 0.012, rem);
    // (on stairs that climb: once it lies on them they take it up as it lies)
    if (b.lift && nC && b.tc > 0.4) { const q = b.lift, v = q.sp * DT; b.x += q.dx * v; b.y += q.dy * v; b.z += q.dz * v; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.still = 0; b.t = min(b.t, 2); return; }
    if (nC) solve(b);
    // (a broad one leaning on something: its foot slides away from under it)
    if (b.broad) { b.grip = 1; if (AR[4] < 0.7) for (let i = 0; i < nC; i++) if (CL[i] > 0 && abs(NY[i]) < 0.8) { b.grip = 0.15; break; } }
    { const v = sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz); if (v > VMAX) { const k = VMAX / v; b.vx *= k; b.vy *= k; b.vz *= k; } const o = sqrt(b.wx * b.wx + b.wy * b.wy + b.wz * b.wz); if (o > WMAX) { const k = WMAX / o; b.wx *= k; b.wy *= k; b.wz *= k; } }
    b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
    { const h = 0.5 * DT, x = b.qx, y = b.qy, z = b.qz, q = b.qw, wx = b.wx, wy = b.wy, wz = b.wz; const nx = x + h * (wx * q + wy * z - wz * y), ny = y + h * (wy * q + wz * x - wx * z), nz = z + h * (wz * q + wx * y - wy * x), nw = q - h * (wx * x + wy * y + wz * z), l = 1 / sqrt(nx * nx + ny * ny + nz * nz + nw * nw); b.qx = nx * l; b.qy = ny * l; b.qz = nz * l; b.qw = nw * l; }
    let up = 0, firmly = true, loaded = 0, vx = 0, vy = 0, vz = 0;
    if (nC) {
      let mx = 0, my = 0, mz = 0;
      for (let i = 0; i < nC; i++) {
        // sunk into it: lifted out a part of the way (its place alone, nothing added to its speed)
        const nx = NX[i], ny = NY[i], nz = NZ[i], s = CS[i] + (relX(b, i) * nx + relY(b, i) * ny + relZ(b, i) * nz) * DT + mx * nx + my * ny + mz * nz;
        if (s < -SLOP) { const p = min(0.03, (-s - SLOP) * 0.45); mx += nx * p; my += ny * p; mz += nz * p; }
        if (CL[i] > 0 && ny > 0.5) { up++; if (CL[i] > loaded) { loaded = CL[i]; vx = CVX[i]; vy = CVY[i]; vz = CVZ[i]; } }
      }
      b.x += mx; b.y += my; b.z += mz;
      bounce(b);
      if (up || b.tc) b.tc += DT;
      // (rolling and turning on the spot die out; the longer it takes to lie still, the faster)
      // (not while it is still going over an edge: that is let run, and helped along when it hangs in the balance)
      firmly = b.tc < 0.5 || b.tc > 2.6 || borne();
      const k = !firmly && b.tc > 0.8 && b.wx * b.wx + b.wy * b.wy + b.wz * b.wz < 5 ? 1 + 3 * DT : 1 - (1.6 + (firmly ? 6 * max(0, b.tc - 0.6) : 0)) * DT; b.wx *= k; b.wy *= k; b.wz *= k;
      if (up && ((b.tc > 0.8 && firmly) || b.t > 2.3)) { const q = 1 - min(24, 5 * max(b.tc - 0.8, 6 * (b.t - 2.3))) * DT; b.vx = vx + (b.vx - vx) * q; b.vz = vz + (b.vz - vz) * q; }
    } else if (b.tc || (b.wet && !b.float && b.wd > 0.12)) b.tc += DT;
    if (!b.light) {
      const lo = b.y - b.ey;
      // (over nothing at all, and well under where it was let go: no need to wait for the bottom)
      if (!nC && b.home && b.y < b.home.y - 3 && b.n % 12 === 0 && w.floorBelow(b.x, b.y, b.z) < w.killY + 0.5) { back(b, w, false); return; }
      if (b.y < w.killY || (b.wet && b.wd > 15 && b.y < b.lvl - 1.2) || (nC && lavaAt(w, b.x, lo, b.z))) { back(b, w, b.y >= w.killY); return; }
    }
    // is it lying still?
    const dx = b.vx - vx, dy = b.vy - vy, dz = b.vz - vz, v2 = dx * dx + dy * dy + dz * dz, o2 = (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz) * b.r * b.r;
    const late = b.tc > 1.9 ? 6 : b.tc > 1.4 ? 2.2 : 1, afloat = b.wet && b.float && b.wd > 0.12;
    if (afloat) { b.ft = (b.ft || 0) + DT; if ((v2 < 0.012 && o2 < 0.02) || b.ft > 1.6 || b.t > 2.6) b.still += DT; else b.still = 0; if (b.still > 0.25) rest(b, w, true); return; }
    b.ft = 0;
    if (b.belt && up) { b.still = 0; b.tc = min(b.tc, 0.9); b.t = min(b.t, 2); return; }
    if (up && firmly && v2 < 0.004 * late * late && o2 < 0.005 * late * late) b.still += DT; else b.still = max(0, b.still - 3 * DT);
    if ((b.still > 0.05 || b.tc > 1.9) && b.t < 2.6 && tip(b)) return;
    if (b.still > (late > 1 ? 0.1 : 0.22) || (nC && ((b.tc > (firmly ? 1.9 : 2.6) && v2 < 0.2) || (b.tc > 1 && b.t > 2.8 && v2 < (b.t > 2.92 ? 4 : 0.9))))) rest(b, w, false);
  }
  // is its middle over what bears it? (a finger's breadth out is let be)
  const DC = [], DS = []; for (let i = 0; i < 12; i++) { DC.push(cos(i * PI / 6)); DS.push(sin(i * PI / 6)); }
  function borne() {
    for (let k = 0; k < 12; k++) { let m = -1; for (let i = 0; i < nC; i++) if (CL[i] > 0) { const d = CX[i] * DC[k] + CZ[i] * DS[k]; if (d > m) m = d; } if (m < -0.006) return false; }
    return true;
  }
  // its broad side on what bears it, however steep that is
  function faced() { for (let i = 0; i < nC; i++) if (CL[i] > 0 && NY[i] > 0.4 && abs(NX[i] * R[1] + NY[i] * R[4] + NZ[i] * R[7]) > 0.9) return true; return false; }
  const leans = () => { for (let i = 0; i < nC; i++) if (CL[i] > 0 && abs(NY[i]) < 0.8) return true; return false; };
  // would it not stay so? Not over what bears it; or thin, on its edge, and nothing to lean on (a broad one: whatever it leans on)
  function uneasy(b) {
    axes(b);
    if (AR[4] < 0.55 && min(b.hx, b.hz) > b.hy * 2.4 && !faced()) if (b.broad || !leans()) return true;
    return !borne();
  }
  // a thin thing standing on its edge with nothing to lean on goes over: turned about that edge, just hard enough to pass the top
  // (a wall in the way: the other way next)
  function tip(b) {
    if (b.ball || b.tips > 2 || min(b.hx, b.hz) < b.hy * 2.4) return false;
    axes(b);
    if (AR[4] > 0.55 || faced()) return false;
    // (leaning on something: a broad one away from it, any other may stay so)
    let nx = 0, nz = 0; for (let i = 0; i < nC; i++) if (CL[i] > 0 && abs(NY[i]) < 0.8) { if (!b.broad) return false; nx += NX[i]; nz += NZ[i]; }
    const a = R[1] * nx + R[7] * nz, s = (abs(a) > 0.2 ? (a < 0 ? 1 : -1) : R[4] < 0 ? -1 : 1) * (b.tips & 1 ? -1 : 1), l = hypot(R[1], R[7]) || 1, h = b.ey, t = b.hy, q = 1.3 * sqrt(1.5 * b.g * (hypot(h, t) - h) / (h * h + t * t)) * s / l;
    b.wx = -R[7] * q; b.wy = 0; b.wz = R[1] * q; b.vx = -b.wz * h; b.vz = b.wx * h; b.still = 0; b.tips++; b.tc = min(b.tc, 0.9);
    return true;
  }
  // in the water: what floats is held at its face and rights itself, what does not sinks slowly
  function swim(b, w) {
    const k = min(1, max(0, (b.lvl - (b.y - b.ey)) / (2 * b.ey)));
    const was = b.wet; b.wet = k > 0;
    if (!k) return;
    if (!was) { if (b.wd > 0.02 && b.vy < -0.8 && !b.quiet && !b.light) IP.splash(b); if (b.wd > 0.12) { b.vx *= 0.75; b.vz *= 0.75; b.vy *= 0.55; } }
    if (b.wd <= 0.12) return;
    b.vy += b.g * k * (b.float ? 1.75 : 0.45) * DT;
    const d = 1 - min(0.5, (b.float ? 4.5 : 4) * k * DT), o = 1 - min(0.5, (b.float ? 4 : 2) * k * DT);
    b.vx *= d; b.vy *= d; b.vz *= d; b.wx *= o; b.wy *= o; b.wz *= o;
    if (b.float) { const s = R[4] < 0 ? -1 : 1, q = 14 * k * DT * s; b.wx += -R[7] * q; b.wz += R[1] * q; }
  }
  IP.splash = function () {};

  // ------------------------------------------------------------------------------------------------ at rest
  // what holds it up now: the boxes under it (or it leans on), as they stand; terr: the ground itself
  function holds(b) {
    const L = [];
    for (let i = 0; i < nC; i++) if (CE[i] && CS[i] < 0.03 && !L.some((q) => q.c === CE[i].c)) { const c = CE[i].c; L.push({ c, x: c.x0, y: c.y1, z: c.z0, up: NY[i] > 0.5 }); }
    return L;
  }
  function rest(b, w, afloat) {
    // (wedged into something: out of it first)
    if (!afloat && !b.light && b.tries < 3) { b.near = null; gather(b, w); if (deep(b) > 0.02) { b.tries++; if (b.t > 2.6) { IP.settle(b, w); return; } IP.free(b, w); b.still = 0; b.tc = min(b.tc, 0.9); return; } }
    // (its time is up while it still goes over, or hangs on an edge: it goes down flat, close by; no room for that, it leans on as it does, or
    // goes where there is)
    let ease = null;
    if (!afloat && !b.light && !b.ball && uneasy(b)) {
      const x = b.x, y = b.y, z = b.z, q = [b.qx, b.qy, b.qz, b.qw], l = leans();
      if (flatAt(b, w, x, y, z, yawOf(b)) || !l) { lay(b, w, x, y, z, yawOf(b), true); ease = { t: 1, x: x - b.x, y: y - b.y, z: z - b.z, q: new THREE.Quaternion(...q) }; }
      else { IP.turn(b, ...q); IP.place(b, x, y, z); gather(b, w); }
    }
    if (!ease) { b.x = r3(b.x); b.y = r3(b.y); b.z = r3(b.z); IP.turn(b, r4(b.qx), r4(b.qy), r4(b.qz), r4(b.qw)); }
    // (set right down: a hair of air left under it is taken away)
    if (!afloat && !ease) { touch(b, w, 0.02, 0); let s = 1e9; for (let i = 0; i < nC; i++) if (NY[i] > 0.5 && CS[i] / NY[i] < s) s = CS[i] / NY[i]; if (s < 1e8 && s > 0) b.y -= s; touch(b, w, 0.02, 0); }
    if (!b.light && !b.guest && !(afloat ? IP.within(b, w) : IP.within(b, w) && !onUnseen())) { back(b, w, false); if (b.awake) return; }
    sleep(b, afloat);
    if (ease && b.gr && !b.quiet) b.gr.ease = ease;
  }
  const onUnseen = () => { let any = false; for (let i = 0; i < nC; i++) if (NY[i] > 0.5 && CS[i] < 0.02) { if (!CE[i] || !(CE[i].c.ghost || CE[i].c.veil || CE[i].c.arrVeil)) return false; any = true; } return any; };
  function sleep(b, afloat) {
    b.awake = false; b.adrift = !!afloat; b.sup = afloat ? null : holds(b);
    b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.acc = 0; b.near = null;
    b.px = b.x; b.py = b.y; b.pz = b.z; b.pa = b.qx; b.pb = b.qy; b.pc = b.qz; b.pd = b.qw;
    if (b.onRest) b.onRest(b);
  }
  // Can a hand get at it? Someone standing on ground they can walk to, its eyes within reach of it (game.js: 3.2 m, over the thing's
  // middle), wall or no wall between them, as ever. By who let it go is always near enough; so is what lies on a carriage, or in the lift chamber
  IP.within = function (b, w) {
    const y = b.y - b.ey + 0.3, P = G.player;
    if (b.y < w.killY + 0.3) return false;
    if (P && P.pos && !P.dead && hypot(P.pos.x - b.x, (P.pos.y + 1.62 - y) * 1.0, P.pos.z - b.z) < 2.7 && P.grounded !== false) return true;
    if (!w.nf || !w.Wn) return true;
    if (w.movers) for (const m of w.movers) { const c = m.col; if (b.x > c.x0 - 0.6 && b.x < c.x1 + 0.6 && b.z > c.z0 - 0.6 && b.z < c.z1 + 0.6 && y > c.y1 - 0.5 && y < c.y1 + 2) return true; }
    if (w.arrival && G.Arrival && G.Arrival.inside && G.Arrival.inside(b)) return true;
    const M = w.reachMask && w.reachMask.length === w.nf.length ? w.reachMask : null, cx = floor(b.x) + (w.xo || 0), cz = floor(b.z) + (w.zo || 0), L = w.L || 1;
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const ix = cx + dx, iz = cz + dz; if (ix < 0 || iz < 0 || ix >= w.Wn || iz >= w.Dn) continue;
      const h = max(0, hypot(ix - (w.xo || 0) + 0.5 - b.x, iz - (w.zo || 0) + 0.5 - b.z) - 0.35);
      for (let k = 0; k < L; k++) {
        const i = k * w.N + iz * w.Wn + ix, f = w.nf[i];
        if (f === -Infinity) break;
        if (w.nb[i] || (M && !M[i]) || f < w.killY + 1) continue;
        const d = f + 1.62 - y; if (h * h + d * d < 7.8 && !lavaAt(w, ix - (w.xo || 0) + 0.5, f, iz - (w.zo || 0) + 0.5)) return true;
      }
    }
    return false;
  };
  // the nearest floor to (x, y, z) you can walk to, stand on and are not burnt on; null: none
  IP.spot = function (w, x, y, z) {
    if (!w.nf || !w.Wn) return w.nearestGround ? w.nearestGround(x, y, z, 40) : null;
    const M = w.reachMask && w.reachMask.length === w.nf.length ? w.reachMask : null, xo = w.xo || 0, zo = w.zo || 0, cx = floor(x) + xo, cz = floor(z) + zo, L = w.L || 1;
    let best = null, bs = Infinity;
    for (let rr = 0; rr <= 40 && rr - 1.5 < bs; rr++) for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx += abs(dz) === rr ? 1 : 2 * rr || 1) {
      const ix = cx + dx, iz = cz + dz; if (ix < 1 || iz < 1 || ix >= w.Wn - 1 || iz >= w.Dn - 1) continue;
      for (let k = 0; k < L; k++) {
        const i = k * w.N + iz * w.Wn + ix, f = w.nf[i];
        if (f === -Infinity) break;
        if (w.nb[i] || f < w.killY + 2 || (M && !M[i]) || (w.nhz && w.nhz[i])) continue;
        const px = ix - xo + 0.5, pz = iz - zo + 0.5, s = hypot(px - x, pz - z) + max(0, abs(f - y) - 1) * 0.6 + (w.npen && w.npen[i] > 0.36 ? 1.5 : 0);
        if (s >= bs) continue;
        const fl = w.floorBelow(px, f + 0.3, pz); if (abs(fl - f) > 0.3 || unseenAt(w, px, fl, pz) || w.voidBelow(px, f + 0.2, pz) || lavaAt(w, px, f, pz)) continue;
        bs = s; best = { x: px, y: fl, z: pz };
      }
    }
    return best;
  };
  // is there still floor at p - one that is seen, no lava on it?
  const firm = (w, p) => { if (!p) return false; const f = w.floorBelow(p.x, p.y + 0.4, p.z); return f > p.y - 0.6 && f > w.killY + 0.5 && !lavaAt(w, p.x, f, p.z) && !unseenAt(w, p.x, f, p.z); };
  const unseenAt = (w, x, y, z) => { Q.length = 0; w.query(x - 0.05, y - 0.03, z - 0.05, x + 0.05, y + 0.03, z + 0.05, Q); return Q.some((c) => c.ghost || c.veil || c.enemyOnly) && !Q.some((c) => !c.ghost && !c.veil && !c.enemyOnly && c.x0 <= x && c.x1 >= x && c.z0 <= z && c.z1 >= z && abs(c.y1 - y) < 0.05); };
  // fallen where nobody gets at it: back over the ground it was let go by, dropped from a hand's breadth. Again in vain: laid down flat
  function back(b, w, burnt) {
    if (burnt && !b.quiet) IP.burnt(b);
    if (b.guest && !b.alone) { b.awake = false; b.lost = 1.2; b.sup = null; b.near = null; return; }
    let h = b.home;
    if (!firm(w, h)) h = IP.spot(w, h ? h.x : b.x, h ? h.y : b.y, h ? h.z : b.z) || (G.player && G.player.pos ? { x: G.player.pos.x, y: G.player.pos.y, z: G.player.pos.z } : null);
    if (!h) { sleep(b, false); return; }
    b.home = { x: h.x, y: h.y, z: h.z };
    b.backs++; b.wet = false; b.tips = 0;
    // (a different way each time, but the same on every screen: by the thing's own count, not by lot)
    const a = b.qy * 3 + b.backs * 2.4;
    if (b.backs > 1) { lay(b, w, h.x, h.y, h.z, a); if (b.gr && !b.quiet && !b.guest) b.gr.n++; return; }
    IP.flat(b, a); IP.place(b, h.x, max(w.floorBelow(h.x, h.y + 0.4, h.z), h.y) + b.ey + 0.35, h.z);
    b.vx = cos(a) * 0.4; b.vz = sin(a) * 0.4; b.vy = 0; b.wx = 0.8 * sin(a); b.wz = 0.8 * cos(a); b.wy = 1; b.tc = 0; b.t = 0; b.still = 0;
    IP.free(b, w);
    if (b.gr && !b.quiet && !b.guest) { b.gr.n++; IP.setState(b, IP.state(b)); tell(IP.onStir, b.gr); }
  }
  IP.burnt = function () {};
  // set down flat and still at (x, z) on the floor under y: its length turned until it fits, a step aside where it fits no way
  const yawOf = (b) => atan2(-2 * (b.qx * b.qz - b.qw * b.qy), 1 - 2 * (b.qy * b.qy + b.qz * b.qz));
  // flat by (x0, y, z0) where there is room for it: true, and it is there; none: false, and it is where it stands least deep in something
  function flatAt(b, w, x0, y, z0, a0, last) {
    let bd = 1e9, bp = null;
    for (let k = 0; k < 108; k++) {
      const ring = k < 12 ? 0 : 0.3 * (1 + floor((k - 12) / 32)), t = ring ? floor((k - 12) / 4) * PI / 4 : 0, x = x0 + cos(t) * ring, z = z0 + sin(t) * ring, a = a0 + k * PI / (ring ? 4 : 12), fl = w.floorBelow(x, y + 0.4, z);
      if (!last && !firm(w, { x, y, z })) continue;
      if (ring && walled(w, x0, y + 0.2, z0, x, z)) continue;
      IP.flat(b, a); IP.place(b, x, (fl > -90 ? fl : y) + b.ey + 0.02, z); gather(b, w);
      if (b.grids.length) { const h = groundH(b.grids, x, z, y + 0.5); if (h > fl - 0.8 && groundOf(b.grids[0], x, z)) { const l = 1 / sqrt(1 + GX * GX + GZ * GZ); up(b, -GX * l, l, -GZ * l, a); IP.place(b, x, h + b.hy + 0.005, z); gather(b, w); if (h < fl - 0.03 && deep(b) > 0.012) { IP.flat(b, a); IP.place(b, x, fl + b.ey + 0.02, z); gather(b, w); } } } // (a box stands on that ground: on it)
      const d = deep(b); if (d < 0.012) return true;
      if (d < bd) { bd = d; bp = [b.x, b.y, b.z, b.qx, b.qy, b.qz, b.qw]; }
    }
    if (bp) { IP.turn(b, bp[3], bp[4], bp[5], bp[6]); IP.place(b, bp[0], bp[1], bp[2]); gather(b, w); }
    return false;
  }
  // (go: that is all, it is not at rest yet)
  function lay(b, w, x0, y, z0, a0, go) {
    if (!flatAt(b, w, x0, y, z0, a0)) { const q = IP.spot(w, x0, y, z0); if (q) flatAt(b, w, q.x, q.y, q.z, a0, true); }
    touch(b, w, 0.06, 0); let s = 1e9; for (let i = 0; i < nC; i++) if (NY[i] > 0.5 && CS[i] / NY[i] < s) s = CS[i] / NY[i]; if (s < 1e8) b.y -= s;
    b.x = r3(b.x); b.y = r3(b.y); b.z = r3(b.z);
    axes(b); touch(b, w, 0.03, 0); if (!go) sleep(b, false);
  }
  const walled = (w, x, y, z, x1, z1) => { const l = hypot(x1 - x, z1 - z); return !!w.raycast(vec(x, y, z), vec((x1 - x) / l, 0, (z1 - z) / l), l); };
  // its thin side along (nx, ny, nz), its length turned by a
  function up(b, nx, ny, nz, a) {
    const s = sin(a / 2), c = cos(a / 2), k = sqrt(2 * (1 + ny)), x = nz / k, z = -nx / k, w = k / 2;
    IP.turn(b, x * c - z * s, w * s, z * c + x * s, w * c);
  }
  // how deep it stands in what is solid
  function deep(b) {
    axes(b); let d = 0;
    for (const e of b.near) { const c = e.c; if (!c.alive || !gaps(b, c.x0, c.y0, c.z0, c.x1, c.y1, c.z1, 0)) continue; let s = -1e9; for (let i = 0; i < 15; i++) if (S[i] > s) s = S[i]; if (-s > d) d = -s; }
    if (b.grids.length) { const h = groundH(b.grids, b.x, b.z, b.y + 0.6) - b.y; if (h > d && h < 5) d = h; }
    return d;
  }
  IP.deep = (b, w) => { gather(b, w); return deep(b); };
  // let go (or left) inside something - out of a chest, by a wall: up over it, else beside it, else home
  IP.free = function (b, w) {
    gather(b, w); if (deep(b) < 0.02) return true;
    const x = b.x, y = b.y, z = b.z, at = (dx, dy, dz) => { b.x = x + dx; b.y = y + dy; b.z = z + dz; gather(b, w); return deep(b) < 0.012; };
    let ok = false;
    // (aside: only what can be seen from over where it belongs - else it would be put behind the wall it was let go against)
    const seen = () => { const q = b.home; if (!q || !w.raycast) return true; const o = new THREE.Vector3(q.x, max(q.y + 0.25, b.y), q.z), d = new THREE.Vector3(b.x - o.x, b.y - o.y, b.z - o.z), l = d.length(); if (l < 0.02) return true; const t = w.raycast(o, d.divideScalar(l), l); return !(t && t.t < l); };
    for (let r = 0.06; r <= 1.62 && !ok; r += r < 0.5 ? 0.08 : 0.16) {
      ok = at(0, r, 0) && seen();
      if (r <= 1.02 && !b.light) for (let k = 0; k < 8 && !ok; k++) { const a = k * PI / 4; ok = at(cos(a) * r, 0.03, sin(a) * r) && seen(); }
    }
    if (!ok && b.home) { b.x = b.home.x; b.z = b.home.z; b.y = b.home.y + b.ey + 0.1; for (let h = 0; h < 1 && !ok; h += 0.1) { b.y += h ? 0.1 : 0; gather(b, w); ok = deep(b) < 0.012; } }
    if (!ok) { b.x = x; b.y = y; b.z = z; }
    b.px = b.x; b.py = b.y; b.pz = b.z; gather(b, w);
    return ok;
  };
  // held where it is put, as a save or another screen has it; nothing under it: it falls from there
  IP.setRest = function (b, w, r, afloat) {
    IP.place(b, r[0], r[1], r[2]); IP.turn(b, r[3], r[4], r[5], r[6]); gather(b, w);
    if (afloat) { sleep(b, true); return true; }
    touch(b, w, 0.03, 0);
    let ok = false; for (let i = 0; i < nC; i++) if (NY[i] > 0.3 && CS[i] < 0.025) ok = true;
    sleep(b, false);
    return ok;
  };

  // ------------------------------------------------------------------------------------------------ time
  // a frame of it, in whole steps; what is left over is drawn between the last two (IP.pose)
  IP.advance = function (b, dt, w) {
    if (!b.awake) return;
    w = w || G.world; if (!w) return;
    // (what moves near it: how fast, over this frame)
    if (b.near && dt > 0) for (const e of b.near) { const c = e.c; if (c.x0 !== e.x || c.y1 !== e.y || c.z0 !== e.z) { e.vx = (c.x0 - e.x) / dt; e.vy = (c.y1 - e.y) / dt; e.vz = (c.z0 - e.z) / dt; if (abs(e.vx) + abs(e.vy) + abs(e.vz) > 12) e.vx = e.vy = e.vz = 0; e.x = c.x0; e.y = c.y1; e.z = c.z0; } else if (e.vx || e.vy || e.vz) e.vx = e.vy = e.vz = 0; }
    b.acc += min(dt, 0.1);
    while (b.acc >= DT && b.awake) {
      b.acc -= DT;
      b.px = b.x; b.py = b.y; b.pz = b.z; b.pa = b.qx; b.pb = b.qy; b.pc = b.qz; b.pd = b.qw;
      step(b, w, b.acc);
    }
  };
  // where it will come to rest, worked out at once and quietly (a save made while it is in the air). Kept until it is stirred again
  IP.ahead = function (b, w) {
    if (!b.awake) return b;
    if (b.fin && b.fin.of === b.rev) return b.fin;
    const c = Object.assign({}, b, { quiet: true, onRest: null, near: null, fin: null });
    for (let i = 0; i < 1100 && c.awake; i++) step(c, w || G.world, 0);
    if (c.awake) lay(c, w || G.world, c.home ? c.home.x : c.x, c.home ? c.home.y : c.y, c.home ? c.home.z : c.z, 0);
    axes(b);
    c.of = b.rev; b.fin = c;
    return c;
  };
  IP.settle = function (b, w) { w = w || G.world; if (!b.awake) return; if (b.light) { sleep(b, false); return; } lay(b, w, b.x, b.y, b.z, yawOf(b)); if (!b.guest && !IP.within(b, w)) { const h = firm(w, b.home) ? b.home : IP.spot(w, b.x, b.y, b.z); if (h) lay(b, w, h.x, h.y, h.z, 0); } };
  // ================================================================================================ the things on the ground
  // gr (inventory.js IV.ground): { it, g (at its lowest point, under its middle), look (inside g: the thing itself, turned as it lies), ring, tag,
  // pos (a hand over g: what is aimed at), b (its body) }, and in a shared game gid, o (whose reckoning goes for it) and n (how often it was
  // stirred). Told outside: IP.onStir(gr) (let go again), IP.onRest(gr) (come to rest).
  const vec = (x, y, z) => new THREE.Vector3(x, y, z), UPV = vec(0, 1, 0), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), FLATQ = new THREE.Quaternion().setFromAxisAngle(vec(1, 0, 0), -PI / 2);
  const rnd = (a, b) => a + Math.random() * (b - a);
  IP.me = 0; IP.onStir = null; IP.onRest = null;
  const tell = (f, gr) => { if (f) { try { f(gr); } catch (e) { console.error(e); } } };
  // the ground by p, where a thing let go there belongs: the floor under it; over a pit or off an edge (nothing within 3 m below) the floor
  // under your feet, else the nearest ground
  IP.homeOf = function (w, p) {
    const fl = w.floorBelow(p.x, p.y + 0.6, p.z), h = { x: p.x, y: fl, z: p.z };
    if (fl > -50 && fl > p.y - 3 && firm(w, h)) return h;
    const P = G.player;
    if (P && P.pos) { const f0 = w.floorBelow(P.pos.x, P.pos.y + 0.6, P.pos.z), q = { x: P.pos.x, y: f0, z: P.pos.z }; if (f0 > -50 && f0 > P.pos.y - 3 && firm(w, q)) return q; }
    const at = P && P.pos ? P.pos : p, n = IP.spot(w, at.x, at.y, at.z) || (w.nearestGround && w.nearestGround(at.x, at.y, at.z, 40));
    return n ? { x: n.x, y: n.y, z: n.z } : { x: at.x, y: at.y, z: at.z };
  };
  // a look that comes with no measures of its own: measured, and hung by its middle
  function measure(look) {
    look.updateMatrixWorld(true);
    const bx = new THREE.Box3().setFromObject(look); if (bx.isEmpty()) return { half: vec(0.1, 0.05, 0.1), mass: 1, mat: 'leather' };
    const c = bx.getCenter(vec(0, 0, 0)), h = bx.getSize(vec(0, 0, 0)).multiplyScalar(0.5);
    for (const o of look.children) o.position.sub(c);
    return { half: h, mass: 1, mat: 'leather' };
  }
  // a thing (its look made) given its body and set going. L: { half, mass, mat, float } (js/groundlook.js; none: measured). o:
  //  v [x, y, z]: thrown so (from your hands: IP.hand); rest { pos, q, f }: it lies there (a save; no q: laid flat); net: as another screen
  //  tells it (IP.pack); none of them: it springs up a little and falls beside where it was
  IP.put = function (gr, L, p, o) {
    o = o || {};
    const w = G.world; L = L || measure(gr.look);
    const b = (gr.b = IP.body(L)); b.gr = gr; b.at = p;
    b.inner = !!(w.arrival && G.Arrival && G.Arrival.inside && G.Arrival.inside(p));
    gr.n = 0; gr.o = IP.me;
    if (o.net && IP.unpack(gr, o.net)) return gr;
    if (o.rest) {
      const r = o.rest; b.home = { x: p.x, y: p.y, z: p.z };
      if (Array.isArray(r.q) && r.q.length === 4 && r.q.every(Number.isFinite) && hypot(...r.q) > 0.5) { IP.turn(b, ...r.q); if (!IP.setRest(b, w, [p.x, p.y + b.ey, p.z, b.qx, b.qy, b.qz, b.qw], !!r.f)) { wakeUp(b); IP.free(b, w); } } else lay(b, w, p.x, p.y, p.z, rnd(0, 6.28));
      if (!b.awake) landed(gr); show(gr);
      return gr;
    }
    b.home = IP.homeOf(w, p);
    const over = !(w.floorBelow(p.x, p.y + 0.6, p.z) > p.y - 3) && !o.v, at = over ? b.home : p, yaw = o.yaw === undefined ? rnd(0, 6.28) : o.yaw;
    if (o.v) {
      // (held across, its broad side up, and let go with a turn of the wrist)
      IP.flat(b, yaw + rnd(-0.35, 0.35)); IP.place(b, at.x, at.y, at.z); b.vx = o.v[0]; b.vy = o.v[1]; b.vz = o.v[2];
      const s = rnd(1.5, 4) * (Math.random() < 0.5 ? -1 : 1); b.wx = cos(yaw) * s + rnd(-1, 1); b.wz = -sin(yaw) * s + rnd(-1, 1); b.wy = rnd(-2.5, 2.5);
    } else {
      const a = rnd(0, 6.28), s = rnd(0.7, 1.3); up(b, sin(a) * 0.3, sqrt(1 - 0.09), cos(a) * 0.3, yaw); IP.place(b, at.x, max(at.y, b.home.y) + b.ey + 0.1, at.z);
      b.vx = cos(a) * s; b.vz = sin(a) * s; b.vy = rnd(2.2, 2.9); b.wx = rnd(-3, 3); b.wy = rnd(-3, 3); b.wz = rnd(-3, 3);
    }
    IP.free(b, w); IP.setState(b, IP.state(b)); show(gr);
    return gr;
  };
  // from your hands, the way you look: where it is let go, how fast, and how it is held
  IP.hand = function () {
    const P = G.player, w = G.world, f = P.forward(), l = hypot(f.x, f.z) || 1, rx = -f.z / l, rz = f.x / l, ey = P.pos.y + (P.eyeH || 1.62) - 0.28;
    const d = vec(f.x * 0.5 + rx * 0.16, max(-0.35, f.y * 0.5), f.z * 0.5 + rz * 0.16), n = d.length(), o = vec(P.pos.x, ey, P.pos.z), hit = w.raycast(o, d.clone().divideScalar(n), n + 0.3), k = hit ? max(0, hit.t - 0.3) / n : 1;
    return { pos: o.addScaledVector(d, min(1, k)), v: [f.x * 2.5 + P.vel.x * 0.7, f.y * 2 + 1.5 + max(0, P.vel.y) * 0.4, f.z * 2.5 + P.vel.z * 0.7], yaw: P.yaw };
  };
  // ---- drawn: between its last two steps, or easing over to where another screen has it
  function show(gr) {
    const b = gr.b, k = b.awake ? b.acc / DT : 1, s = b.pa * b.qx + b.pb * b.qy + b.pc * b.qz + b.pd * b.qw < 0 ? -1 : 1, i = 1 - k;
    let x = b.px * i + b.x * k, y = b.py * i + b.y * k, z = b.pz * i + b.z * k, dy = 0;
    QA.set(b.pa * i * s + b.qx * k, b.pb * i * s + b.qy * k, b.pc * i * s + b.qz * k, b.pd * i * s + b.qw * k).normalize();
    if (gr.ease) { const e = gr.ease, q = e.t * e.t * (3 - 2 * e.t); x += e.x * q; y += e.y * q; z += e.z * q; QB.copy(e.q); QA.slerp(QB, q); }
    if (b.adrift) dy = sin(clock * 1.7 + b.x * 3) * 0.018;
    const a = QA.x, c = QA.y, d = QA.z, e = QA.w, ey = abs(2 * (a * c + e * d)) * b.hx + abs(1 - 2 * (a * a + d * d)) * b.hy + abs(2 * (c * d - e * a)) * b.hz;
    gr.g.position.set(x, y - ey, z); gr.look.position.y = ey + dy; gr.look.quaternion.copy(QA);
    gr.pos.set(x, y - ey + 0.3, z); gr.top = max(0.55, 2 * ey + 0.3);
    if (b.awake && gr.ring) gr.ring.visible = false;
    // (under water: drawn before its face, which would hide them else)
    const o = b.lvl > y - ey + 0.03 && !b.adrift ? -1 : 0; if (gr.ring) gr.ring.renderOrder = o; if (gr.tag) gr.tag.renderOrder = o;
  }
  // come to rest: its ring lies on what bears it, as that slopes
  function landed(gr) {
    const b = gr.b, r = gr.ring; gr.rt = 0;
    if (!r) return;
    let i = -1; for (let k = 0; k < nC; k++) if (NY[k] > 0.5 && CS[k] < 0.03 && (i < 0 || (CL[k] > CL[i]))) i = k;
    r.visible = true; r.scale.setScalar(0.01);
    if (b.adrift) { r.quaternion.copy(FLATQ); r.position.y = b.lvl - (b.y - b.ey) + 0.02; return; }
    if (i < 0) { r.quaternion.copy(FLATQ); r.position.y = 0.02; return; }
    QB.setFromUnitVectors(UPV, vec(NX[i], NY[i], NZ[i])); r.quaternion.copy(QB).multiply(FLATQ);
    r.position.y = max(-0.3, min(0.6, CY[i] + (NX[i] * CX[i] + NZ[i] * CZ[i]) / NY[i] + b.ey)) + 0.02;
  }
  let clock = 0, sndT = 0;
  IP.update = function (dt) {
    const w = G.world, L = G.Inv && G.Inv.ground; if (!w || !L || !L.length || !(dt > 0)) return;
    clock += dt; sndT -= dt;
    let live = 0;
    for (let i = 0; i < L.length; i++) {
      const gr = L[i], b = gr.b; if (!b) continue;
      if (b.awake) {
        live++;
        IP.advance(b, dt, w);
        if (b.hit) { knock(gr); b.hit = 0; }
        if (!b.awake && !b.lost) { landed(gr); own(gr); if (!b.guest) tell(IP.onRest, gr); }
        show(gr);
      } else if (b.lost > 0) {
        // (gone into the void on this screen, and it is another's to say where it goes: not said, it goes back by itself)
        b.lost -= dt; if (b.lost <= 0) { b.lost = 0; b.alone = true; b.awake = true; back(b, w, false); if (!b.awake) landed(gr); show(gr); }
      } else if (b.adrift || gr.ease || gr.rt < 1 || (b.sup && b.sup.length && held(gr))) {
        if (gr.ease && (gr.ease.t -= dt / 0.3) <= 0) gr.ease = null;
        // (afloat: the ice closed over that hole again, or its water gone)
        if (b.adrift && (gr.wt = (gr.wt || 0) - dt) <= 0) { gr.wt = 0.7; const l = b.lvl; if (IP.deep(b, w) > 0.04 || !(abs(b.lvl - l) < 0.02)) drop(gr); else b.near = null; }
        if (gr.rt < 1 && gr.ring) { gr.rt = min(1, gr.rt + dt / 0.25); gr.ring.scale.setScalar(max(0.01, gr.rt * (2 - gr.rt))); }
        show(gr);
      }
      if (gr.goal && (!b.awake || (gr.goal.t -= dt) < 0)) { const m = gr.goal.m; gr.goal = null; IP.unpack(gr, m, true); }
    }
    if (live > IP.MAX_LIVE) {
      const A = L.filter((q) => q.b && q.b.awake).sort((p, q) => q.b.t - p.b.t);
      for (const gr of A.slice(0, live - IP.MAX_LIVE)) { IP.settle(gr.b, w); landed(gr); show(gr); if (!gr.b.guest) tell(IP.onRest, gr); }
    }
  };
  // where it lies is where it belongs from now on
  function own(gr) { const b = gr.b, q = { x: b.x, y: b.y - b.ey, z: b.z }; if (!b.adrift && !(b.sup && b.sup.some((s) => s.c.navIgnore)) && firm(G.world, q)) b.home = q; }
  // what bears it as it was? Moved a little: it goes along (true: moved). Gone, or moved off: it falls
  function held(gr) {
    const b = gr.b; let dx = 0, dy = 0, dz = 0, went = 0, stood = 0;
    for (const s of b.sup) {
      const c = s.c;
      if (!c.alive) { drop(gr); return true; }
      const x = c.x0 - s.x, y = c.y1 - s.y, z = c.z0 - s.z;
      if (!x && !y && !z) { if (s.up) stood++; continue; }
      if (!s.up || abs(x) + abs(y) + abs(z) > 0.8 || (went && abs(x - dx) + abs(y - dy) + abs(z - dz) > 0.002)) { drop(gr); return true; }
      dx = x; dy = y; dz = z; went++; s.x = c.x0; s.y = c.y1; s.z = c.z0;
    }
    if (!went) return false;
    if (stood) { drop(gr); return true; }
    b.x += dx; b.y += dy; b.z += dz; b.px = b.x; b.py = b.y; b.pz = b.z;
    return true;
  }
  // it falls from where it is: every screen sees the same, so nobody is told but where it ends
  function drop(gr) { const b = gr.b; wakeUp(b); if (G.world) IP.free(b, G.world); }
  // stirred by something: thrown on by (v) with a spin (s). This screen reckons it from here
  function stir(gr, vx, vy, vz, sx, sy, sz) {
    const b = gr.b; if (!b || clock - (b.struck || -9) < 0.09) return;
    b.struck = clock;
    const ax = b.awake ? b.vx : 0, ay = b.awake ? b.vy : 0, az = b.awake ? b.vz : 0;
    b.vx = ax + vx; b.vy = max(ay, 0) + vy; b.vz = az + vz; b.wx += sx; b.wy += sy; b.wz += sz; b.lost = 0; b.alone = false; b.backs = 0;
    b.guest = false; gr.o = IP.me; gr.n = (gr.n || 0) + 1; gr.goal = gr.ease = null;
    IP.setState(b, IP.state(b)); tell(IP.onStir, gr);
  }
  IP.stir = stir;
  // from here on it goes by this screen's reckoning, as it flies
  IP.take = function (gr) { const b = gr.b; b.guest = false; gr.o = IP.me; gr.n = (gr.n || 0) + 1; gr.goal = null; IP.setState(b, IP.state(b)); tell(IP.onStir, gr); };
  // a blast at p that reaches r: what lies in its way is thrown (foe: a foe's, for a shared
  // game, where one screen alone reckons those; f: only what is that way)
  IP.blast = function (p, r, foe, f) {
    const w = G.world, L = G.Inv && G.Inv.ground; if (!w || !L || !L.length) return;
    r = min(r, 14) * 1.15;
    for (const gr of L) {
      const b = gr.b; if (!b || b.lost) continue;
      const dx = b.x - p.x, dy = b.y - p.y, dz = b.z - p.z, d = hypot(dx, dy, dz); if (d > r || (f && d > 2 && dx * f.x + dz * f.z < 0.35 * d)) continue;
      if (d > 0.6) { const o = vec(p.x, p.y + 0.1, p.z), v = vec(b.x - o.x, b.y + b.ey + 0.05 - o.y, b.z - o.z), l = v.length(), h = w.raycast(o, v.divideScalar(l || 1), l); if (h && h.t < l - 0.3) continue; }
      const k = (2 + 5.5 * (1 - d / r)) / Math.pow(max(0.5, min(8, b.mass)), 0.3), l = hypot(dx, dz) || 1, a = b.x * 7 + b.z * 13;
      stir(gr, dx / l * k * 0.75, k * 0.62, dz / l * k * 0.75, dz / l * k * 1.4 + sin(a) * 2, cos(a) * 3, -dx / l * k * 1.4 + cos(a) * 2);
    }
  };
  // a shot along o + d that met the world t away: what lay in its line hops
  IP.shot = function (o, d, t) {
    const L = G.Inv && G.Inv.ground; if (!L || !L.length) return;
    for (const gr of L) {
      const b = gr.b; if (!b || b.lost) continue;
      const x = b.x - o.x, y = b.y - o.y, z = b.z - o.z, s = x * d.x + y * d.y + z * d.z; if (s < 0 || s > t + 0.35) continue;
      const r = max(0.09, min(0.26, b.r * 0.55)); if (x * x + y * y + z * z - s * s > r * r) continue;
      const k = 1.5 / Math.pow(max(0.4, min(8, b.mass)), 0.35), a = b.x * 7 + b.z * 13 + (gr.n || 0) * 2;
      stir(gr, d.x * k * 0.9, k * 1.35, d.z * k * 0.9, d.z * k * 2.5 + sin(a) * 2, cos(a) * 4, -d.x * k * 2.5 + cos(a) * 2);
    }
  };
  // the sound of it striking: never more than one in 60 ms, and none for a touch or from afar
  function knock(gr) {
    const b = gr.b, P = G.player; if (b.hit < 0.9 || sndT > 0 || clock - (b.rang || -9) < 0.1 || b.wet || !P) return;
    if (hypot(P.pos.x - b.x, P.pos.y - b.y, P.pos.z - b.z) > 24) return;
    sndT = 0.06; b.rang = clock;
    if (G.sfx && G.sfx.itemHit) G.sfx.itemHit(vec(b.x, b.y, b.z), b.mat, min(1, (b.hit - 0.5) / 5) * min(1.25, 0.55 + b.mass * 0.13));
  }
  IP.splash = function (b) { if (G.Water && G.Water.splash) G.Water.splash(vec(b.x, b.lvl, b.z), min(0.4, 0.12 + b.r * 0.35)); };
  IP.burnt = function (b) { if (G.fx && G.fx.smoke) G.fx.smoke(vec(b.x, b.y + 0.15, b.z), 4, 0.5, 0x241c18, 0.7, 0.8); };
  // two that lie in each other are pushed a little apart (no piles: one may still lie over another's end)
  function part(b) {
    for (const gr of G.Inv.ground) {
      const o = gr.b; if (!o || o === b || o.lost) continue;
      if (abs(o.y - b.y) > b.ey + o.ey) continue;
      const dx = b.x - o.x, dz = b.z - o.z, rs = (min(b.hx, b.hz) + min(o.hx, o.hz)) * 0.9 + (max(b.hx, b.hz) + max(o.hx, o.hz)) * 0.12, d = hypot(dx, dz);
      if (d >= rs) continue;
      const k = 0.16 * (1 - d / rs), a = d > 0.01 ? 0 : b.r * 40 + b.y * 9; b.vx += (d > 0.01 ? dx / d : cos(a)) * k; b.vz += (d > 0.01 ? dz / d : sin(a)) * k;
    }
  }
  // ---- told to another screen, and to a save
  const moverAt = (b) => { const w = G.world, s = b.sup && w.movers && b.sup.find((q) => q.up); return s ? w.movers.findIndex((m) => m.col === s.c) : -1; };
  // s: on its way (its state, and where it goes back to); r: at rest there (f: afloat; c: on which moving floor, and where on it)
  IP.pack = function (gr) {
    const b = gr.b, m = { n: gr.n || 0, o: gr.o };
    if (b.awake) { m.s = IP.state(b); if (b.home) m.h = [r3(b.home.x), r3(b.home.y), r3(b.home.z)]; return m; }
    m.r = [r3(b.x), r3(b.y), r3(b.z), b.qx, b.qy, b.qz, b.qw]; if (b.adrift) m.f = 1;
    const i = moverAt(b); if (i >= 0) { const c = G.world.movers[i].col; m.c = [i, r3(b.x - c.x0), r3(b.y - c.y1), r3(b.z - c.z0)]; }
    return m;
  };
  // false: not something it can be. Newer than what is known here (more often stirred; as often: the lower id's goes), or the end of the same go
  IP.unpack = function (gr, m, now) {
    const b = gr.b, w = G.world, first = gr.n === 0 && !b.t && !b.gone, n = +m.n || 0, o = +m.o || 0;
    if (!b || !(IP.isState(m.s, 13) || IP.isState(m.r, 7))) return false;
    if (!first && !(n > gr.n || (n === gr.n && o <= gr.o))) return true;
    const same = !first && n === gr.n && o === gr.o;
    if (same && m.r && b.awake && !now) { gr.goal = { m, t: 0.8 }; return true; }
    const x = b.x, y = b.y, z = b.z, qx = b.qx, qy = b.qy, qz = b.qz, qw = b.qw;
    gr.n = n; gr.o = o; gr.goal = null; b.gone = true; b.guest = o !== IP.me; b.lost = 0; b.alone = false;
    if (Array.isArray(m.h) && m.h.length === 3 && m.h.every(Number.isFinite)) b.home = { x: m.h[0], y: m.h[1], z: m.h[2] };
    if (m.s) IP.setState(b, m.s);
    else {
      const r = m.r.slice(), mv = Array.isArray(m.c) && m.c.length === 4 && m.c.every(Number.isFinite) && w.movers && w.movers[m.c[0]];
      if (mv) { r[0] = mv.col.x0 + m.c[1]; r[1] = mv.col.y1 + m.c[2]; r[2] = mv.col.z0 + m.c[3]; }
      IP.setRest(b, w, r, !!m.f); if (!b.home) b.home = { x: b.x, y: b.y - b.ey, z: b.z }; landed(gr); own(gr);
    }
    // (over to it from where this screen had it, in a moment)
    if (!first) { const d = hypot(x - b.x, y - b.y, z - b.z); if (d > 0.004 && d < 6) gr.ease = { t: 1, x: x - b.x, y: y - b.y, z: z - b.z, q: new THREE.Quaternion(qx, qy, qz, qw) }; }
    show(gr);
    return true;
  };
  // for a save: where it lies, or will lie. pos: its lowest point, as ever
  IP.saved = function (gr) {
    const b = gr.b; if (!b) return { pos: [r3(gr.g.position.x), r3(gr.g.position.y), r3(gr.g.position.z)] };
    const e = b.lost && b.home ? null : IP.ahead(b, G.world), o = e ? { pos: [r3(e.x), r3(e.y - e.ey), r3(e.z)], q: [r4(e.qx), r4(e.qy), r4(e.qz), r4(e.qw)] } : { pos: [r3(b.home.x), r3(b.home.y), r3(b.home.z)] };
    if (e && e.adrift) o.f = 1;
    return o;
  };

  // ------------------------------------------------------------------------------------------------ what flies out of the fallen (combat.js)
  // A coin, a parcel or a bead: it bounces about as anything does until it is time for it to fly to you, which is combat.js's to say.
  // null: too many in the air, and it goes the plain way
  IP.MAX_BITS = 40; let bits = 0, bitT = -1;
  IP.bit = function (pk, L) {
    const w = G.world, C = G.combat; if (!w) return null;
    if (bitT !== G.game.time) { bitT = G.game.time; bits = 0; for (const p of C.pickups) if (p.b && p.b.awake && !p.homing) bits++; }
    if (bits >= IP.MAX_BITS) return null;
    bits++;
    const orb = pk.kind === 'orb', q = pk.m.position;
    const b = IP.body({ half: orb ? { x: 0.11, y: 0.11, z: 0.11 } : L ? L.half : pk.kind === 'coin' ? { x: 0.09, y: 0.014, z: 0.09 } : { x: 0.16, y: 0.06, z: 0.09 }, mass: orb ? 0.2 : pk.kind === 'coin' ? 0.05 : (L && L.mass) || 1, mat: orb ? 'glass' : (L && L.mat) || 'metal', grav: 20, ball: orb, light: !orb, quiet: true });
    if (orb) { b.guest = b.alone = true; b.home = IP.homeOf(w, q); }
    const a = Math.random() * 6.28; up(b, sin(a) * 0.6, 0.8, cos(a) * 0.6, a * 2); IP.place(b, q.x, q.y, q.z);
    b.vx = pk.v.x; b.vy = pk.v.y; b.vz = pk.v.z; b.wx = rnd(-9, 9); b.wy = rnd(-9, 9); b.wz = rnd(-9, 9);
    IP.free(b, w); IP.setState(b, IP.state(b));
    return b;
  };
  IP.bitStep = function (pk, dt) {
    const b = pk.b; IP.advance(b, dt, G.world);
    if (b.hit > 1.4 && sndT <= 0 && G.player && hypot(G.player.pos.x - b.x, G.player.pos.z - b.z) < 14) { sndT = 0.09; if (G.sfx && G.sfx.itemHit) G.sfx.itemHit(vec(b.x, b.y, b.z), b.mat, 0.3); }
    b.hit = 0; sndT -= dt;
    const k = b.awake ? b.acc / DT : 1, i = 1 - k, s = b.pa * b.qx + b.pb * b.qy + b.pc * b.qz + b.pd * b.qw < 0 ? -1 : 1;
    pk.m.position.set(b.px * i + b.x * k, b.py * i + b.y * k, b.pz * i + b.z * k); pk.m.quaternion.set(b.pa * i * s + b.qx * k, b.pb * i * s + b.qy * k, b.pc * i * s + b.qz * k, b.pd * i * s + b.qw * k).normalize();
  };

  // (for the tests: how a thing lies - sunk: how deep in something solid, air: the least gap under it, held: something under it)
  IP.audit = function (b, w) {
    w = w || G.world; const n = b.near; gather(b, w); const sunk = deep(b); touch(b, w, 0.08, 0);
    let air = 9, held = false; for (let i = 0; i < nC; i++) if (NY[i] > 0.3) { held = true; if (CS[i] < air) air = CS[i]; }
    let under = -1e9; if (b.grids.length) { for (let i = 0; i < nC; i++) if (!CE[i] && -CS[i] > under) under = -CS[i]; }
    const o = { sunk: max(sunk, under), air, held, within: IP.within(b, w), lava: lavaAt(w, b.x, b.y - b.ey, b.z), unseen: onUnseen(), n: nC };
    b.near = n; return o;
  };
  IP._ = { gather, touch, axes, step, lavaAt, firm, lay, contacts: () => { const L = []; for (let i = 0; i < nC; i++) L.push([NX[i], NY[i], NZ[i], CS[i], CL[i], CE[i] ? CE[i].c.idx : -1]); return L; } };
})();
