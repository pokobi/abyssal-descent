'use strict';
// Cover for the fights between players (versus.js): the last guardian's room is a wide bare floor, so things to hide behind are stood in it
// for as long as the bouts last - a wall or a pillar still standing, the stump of a wall broken down aslant, low masonry to crouch behind and
// shoot over - built of the field's own materials in the field's own way. Nothing of it can be broken.
//
//   where    four ways of laying it out (LAY), each also mirrored, never the same way twice running. Every piece has its twin half a turn
//            round the middle of the room, so neither side is the better one. The host tries each place against the room as it is (survey: the
//            pillars, water, drops, fire already there) and moves it, turns it or leaves it out; a way at least 2.2 m wide stays between any
//            two things, so there is no dead end. What it settled on goes out as one number and a few letters in 'vsg' (cv: this bout's, cw:
//            the next one's, sent ahead), and every page lays the same thing from them: the shapes are thrown from that number alone.
//   what     PIECE by its kind, each field's own make of it (MAKE). The boxes that stop you are those of the stones drawn.
//   when     built bit by bit while the next bout is waited for (tick), stood up at the start of it (show), gone when the fights are over
//            (clear): its boxes out of the world, the walkers' grid as it was. A run without fights never has any of it.
(function () {
  const K = G.Coop, U = G.U, V = U.V;
  const CV = (K.Cover = {});
  const PI = Math.PI, now = () => performance.now();

  // ================================================================ the kinds, and the room each takes (half its length, half its depth)
  // C a ruin in the middle: a pillar, two walls off it, low arms (the same after half a turn). M: a long low one in the middle.
  // W a wall still standing. P a pillar. B a wall broken down from one end. L low masonry. U a low heap or block
  const HALF = { C: [3.7, 2.9], M: [2.8, 0.6], W: [2.3, 0.6], P: [0.95, 0.95], B: [2.7, 0.6], L: [1.8, 0.6], U: [1.2, 0.95] };
  const TALLK = { C: 1, W: 1, P: 1, B: 1 };
  CV.HALF = HALF;
  // the low ones: over a crouching body (1.15), under a standing one's gun (its eye at 1.62), and within a jump (1.3)
  const LOW = CV.LOW = 1.24;
  const WAY = CV.WAY = 2.35;   // (what is left between any two things: 2.2 m between the stones themselves, some of which stand out a little)

  // ================================================================ the four ways of laying it out
  // [kind, x, z, turned a quarter] from the middle of the room, one of each pair; the ones after the bar only where others found no room
  const LAY = [
    // the ruin in the middle, walls about it
    { c: 'C', s: [['B', 11, 3, 1], ['L', -5, 11, 0], ['W', 9, 16, 0], ['P', -17, 8, 0], ['L', 20, 10, 1], ['B', -12, 21, 0], ['U', 27, 0, 0], ['W', 25, 20, 1]],
      x: [['U', -26, 12, 0], ['L', 3, 26, 0], ['B', 17, -8, 0], ['P', 30, 9, 0], ['L', -21, 25, 1], ['U', 15, 24, 0], ['W', 12, 9, 1]] },
    // two long walls that pass each other: lanes
    { c: 'M', s: [['W', 8, -4, 1], ['B', -8, 8, 0], ['L', 16, 5, 1], ['W', 17, -12, 0], ['P', 6, 17, 0], ['B', 24, 14, 1], ['L', -17, 19, 0], ['U', 27, -5, 0]],
      x: [['P', -24, 9, 0], ['L', 9, 26, 0], ['U', -6, 25, 0], ['B', 18, 23, 0], ['L', 30, 5, 1], ['W', -27, 22, 1], ['U', 13, 12, 0]] },
    // four tall ones close about a low middle, slants at the corners
    { c: 'M', s: [['P', 9, 2, 0], ['W', -2, 10, 0], ['B', 14, 13, 0], ['B', 15, -12, 1], ['L', 21, 2, 1], ['L', 3, 20, 0], ['W', -22, 14, 1], ['U', 25, 21, 0]],
      x: [['U', -11, 22, 0], ['P', 28, -8, 0], ['L', 12, 27, 0], ['B', -30, 4, 1], ['U', 22, 9, 0], ['L', -14, 5, 1]] },
    // a ring of tall ones, low ones in its gaps and inside it
    { c: 'C', s: [['W', 15, 2, 1], ['P', 9, 13, 0], ['W', -6, 16, 0], ['P', -15, 10, 0], ['L', 11, -6, 0], ['U', 23, 11, 0], ['B', 4, 26, 0], ['L', 26, -7, 1]],
      x: [['B', -23, 20, 0], ['U', -26, 3, 0], ['L', 18, 21, 0], ['L', -9, 9, 1], ['P', 30, 16, 0], ['U', 13, 27, 0]] },
  ];
  CV.LAY = LAY;
  // how far a piece may be moved to find room, the least first (its letter: the place in this list, and 17 more when it is turned as well)
  const OFF = [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [1.5, 1.5], [-1.5, 1.5], [1.5, -1.5], [-1.5, -1.5], [3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, 3], [3, -3], [-3, -3]];

  // one number a bout: the way (0-3), mirrored or not, the dice of the shapes
  const way = (n) => n & 3, mirrored = (n) => (n >> 2) & 1, dice = (n) => n >> 3;
  const hash = (a, b) => { let t = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x5bd1, 0xc2b2ae35); t = Math.imul(t ^ (t >>> 15), 0x2c1b3c6d); t = Math.imul(t ^ (t >>> 12), 0x297a2d39); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };
  const slots = (n) => { const L = LAY[way(n)]; return L.s.concat(L.x); };
  const rect = (k, x, z, r) => { const h = HALF[k], a = r & 1 ? h[1] : h[0], b = r & 1 ? h[0] : h[1]; return { x0: x - a, x1: x + a, z0: z - b, z1: z + b }; };
  const gap = (a, b) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.z0 - b.z1, b.z0 - a.z1));
  // where slot i goes by its letter's number q: the first of the pair about the middle (0, 0)
  const place = (n, S, i, q) => { const s = S[i], o = OFF[q % 17], m = mirrored(n) ? -1 : 1; return { k: s[0], x: (s[1] + o[0]) * m, z: s[2] + o[1], r: (s[3] + (q >= 17 ? 1 : 0)) & 1 }; };
  // the pieces of a word of the host's ([number, letters]): kind, where, turned by r quarters, its dice. The twin has the same dice
  CV.pieces = function (d, c) {
    const out = [], n = d[0] | 0, L = String(d[1] || ''), S = slots(n);
    if (HALF[L[0]]) out.push({ k: L[0], x: c.x, z: c.z, r: mirrored(n) ? 1 : 0, s: dice(n) * 31 + 7, mid: 1 });
    for (let i = 0; i < S.length; i++) {
      const q = parseInt(L[i + 1], 36); if (!(q >= 0) || q >= 34) continue;
      const p = place(n, S, i, q), s = dice(n) * 31 + i * 101 + 11, r = p.r + (hash(s, 1) < 0.5 ? 2 : 0);
      out.push({ k: p.k, x: c.x + p.x, z: c.z + p.z, r: r & 3, s }, { k: p.k, x: c.x - p.x, z: c.z - p.z, r: (r + 2) & 3, s });
    }
    return out;
  };
  const okWord = (d) => Array.isArray(d) && Number.isFinite(d[0]) && typeof d[1] === 'string' && d[1].length > 0 && d[1].length < 32;

  // ================================================================ the room as it is, before anything is stood in it
  // cells of a metre: 1 level floor, 2 a step up or down, -1 a drop, deep water, fire; what stands there as boxes
  let room = null;
  const middle = (w) => w.arenaCenter || V(w.W / 2, 0, w.D / 2);
  const survey = CV.survey = function (w) {
    if (room && room.w === w) return room;
    const c = middle(w), zMax = Math.min(w.ledgeZ || 1e9, (w.arenaD || w.D)), W = w.W, D = Math.ceil(zMax), tally = new Map();
    const at = (x, z) => { const xi = Math.floor(x) + (w.xo || 0), zi = Math.floor(z) + (w.zo || 0); return xi < 0 || zi < 0 || xi >= w.Wn || zi >= w.Dn ? -1 : zi * w.Wn + xi; };
    for (let z = 2; z < D - 2; z++) for (let x = 2; x < W - 2; x++) { const i = at(x, z), f = i < 0 ? -99 : w.nf[i]; if (f > -50) { const k = Math.round(f * 10); tally.set(k, (tally.get(k) || 0) + 1); } }
    let y = 0, most = 0; for (const [k, m] of tally) if (m > most) { most = m; y = k / 10; }
    y = Math.abs(y) < 0.06 ? 0 : y;
    const cell = new Int8Array(W * D).fill(-1); let flat = 0;
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const i = at(x, z); if (i < 0) continue;
      const f = w.nf[i], d = f - y; let s = -1;
      if (f > -50 && d > -0.35 && !(w.nhz && w.nhz[i]) && !(w.unsafeGround && w.unsafeGround(x + 0.5, z + 0.5))) s = Math.abs(d) < 0.08 ? 1 : 2;
      cell[z * W + x] = s; if (s === 1 && x > 1 && z > 1 && x < W - 2 && z < D - 2) flat++;
    }
    const solids = []; let within = 0;
    for (const q of w.colliders.slice().sort((a, b) => b.y1 - a.y1)) {
      if (q.alive === false || q.ghost || q.cover || q.tg || q.shotOnly || q.y1 <= y + 0.5 || q.y0 >= y + 1.9 || q.z0 > D + 3) continue;
      const s = { x0: q.x0, x1: q.x1, z0: q.z0, z1: q.z1 }; if (solids.some((o) => o.x0 <= s.x0 && o.x1 >= s.x1 && o.z0 <= s.z0 && o.z1 >= s.z1)) continue;
      const by = solids.some((o) => gap(o, s) < 0.3);
      solids.push(s); if (s.x0 > 4 && s.x1 < W - 4 && s.z0 > 4 && s.z1 < D - 4 && q.y1 > y + 1 && !by) within++;
    }
    // (what is used or lies there keeps its place too: a chest, a lever)
    for (const it of [...(w.interactables || []), ...(w.destructibles || [])]) { const p = it && (it.pos || (it.mesh && it.mesh.position)); if (p && Number.isFinite(p.x) && p.z < D) solids.push({ x0: p.x - 0.6, x1: p.x + 0.6, z0: p.z - 0.6, z1: p.z + 0.6 }); }
    // (the way in, the length of its wall's opening and a little before it)
    if (!w.ledgeZ) solids.push({ x0: c.x - 3, x1: c.x + 3, z0: D - 2.5, z1: D + 3 });
    return (room = { w, c, y, W, D, cell, solids, flat, within });
  };
  // is there room for this one? (rs: what has been stood there already)
  function fits(R, q, rs) {
    const W = R.W, D = R.D;
    if (q.x0 < WAY || q.z0 < WAY || q.x1 > W - WAY || q.z1 > D - WAY) return false;
    const e = 0.35; for (let z = Math.floor(q.z0 - e); z < q.z1 + e; z++) for (let x = Math.floor(q.x0 - e); x < q.x1 + e; x++) if (R.cell[z * W + x] !== 1) return false;
    for (let z = Math.max(0, Math.floor(q.z0 - WAY)); z < Math.min(D, q.z1 + WAY); z++) for (let x = Math.max(0, Math.floor(q.x0 - WAY)); x < Math.min(W, q.x1 + WAY); x++) if (R.cell[z * W + x] === -1 && gap(q, { x0: x, x1: x + 1, z0: z, z1: z + 1 }) < WAY - 0.3) return false;
    for (const s of R.solids) if (gap(q, s) < WAY) return false;
    for (const s of rs) if (gap(q, s) < WAY) return false;
    return true;
  }
  // how many the room wants (one in the middle and pairs, or pairs alone): 10 to 16, fewer where it is small or has much standing in it already
  const wanted = (R) => Math.max(11, Math.min(16, Math.round(11 + R.flat / 700 - R.within * 0.25)));
  // the host's choice for a bout. was: the last one's, so that the way differs
  CV.pick = function (w, was, n0) {
    const R = survey(w), c = R.c; let n = n0;
    if (n === undefined) { let k = Math.floor(Math.random() * 4); if (was && k === way(was[0])) k = (k + 1 + Math.floor(Math.random() * 3)) & 3; n = k + (Math.random() < 0.5 ? 4 : 0) + 8 * Math.floor(Math.random() * 4096); }
    const S = slots(n), rs = [], want = wanted(R); let L = '-', got = 0;
    for (const k of [LAY[way(n)].c, 'C', 'M']) { const q = rect(k, c.x, c.z, mirrored(n) ? 1 : 0); if (fits(R, q, rs)) { L = k; rs.push(q); got = 1; break; } }
    for (let i = 0; i < S.length; i++) {
      let ch = '-';
      if (got + 2 <= want) for (let q = 0; q < 34; q++) {
        const p = place(n, S, i, q); if ((p.k === 'P' || p.k === 'C') && q >= 17) break;
        const a = rect(p.k, c.x + p.x, c.z + p.z, p.r), b = rect(p.k, c.x - p.x, c.z - p.z, p.r);
        if (gap(a, b) < WAY || !fits(R, a, rs) || !fits(R, b, rs)) continue;
        ch = q.toString(36); rs.push(a, b); got += 2; break;
      }
      L += ch;
    }
    return [n, L, K.Venue ? K.Venue.at(w) : 0];
  };

  // ================================================================ where the two of them start: twins as well
  // far from each other, neither in the other's sight, three metres clear about each. The versus's own way where the room has no such pair
  CV.spots = function (w) {
    if (!cur || cur.w !== w || !K.VS) return null;
    const c = middle(w), by = new Map(), key = (x, z) => Math.round(x * 2) + '|' + Math.round(z * 2), R = survey(w), rs = cur.L.map((p) => rect(p.k, p.x, p.z, p.r));
    let L = []; try { L = K.VS.cells(); } catch (e) { console.error(e); }
    for (const q of L) if (Math.abs(q.y - R.y) < 0.1) by.set(key(q.x, q.z), q);
    const clear = (q) => { const o = { x0: q.x, x1: q.x, z0: q.z, z1: q.z }; return rs.every((r) => gap(r, o) >= 3) && R.solids.every((r) => gap(r, o) >= 1.2); };
    const EYE = [1.62, 1.02], BODY = [1.75, 1.05, 0.35], EYE2 = [1.7, 1.4, 1.2, 0.4], BODY2 = [1.8, 1.5, 1.3, 0.8, 0.6, 0.25];
    const seen = (p, q, A, B) => { const l = Math.hypot(q.x - p.x, q.z - p.z) || 1, ex = (q.z - p.z) / l, ez = -(q.x - p.x) / l; for (const a of A) for (const b of B) for (const t of [0, -0.35, 0.35, -0.18, 0.18]) for (const s of [0, -0.35, 0.35, -0.18, 0.18]) if (w.los(V(p.x + ex * t, p.y + a, p.z + ez * t), V(q.x + ex * s, q.y + b, q.z + ez * s))) return true; return false; };
    let best = null, bs = -1;
    for (const p of U.shuffle([...by.values()])) {
      const d = 2 * Math.hypot(p.x - c.x, p.z - c.z); if (d < 30) continue;
      const s = Math.min(46, d) - Math.max(0, d - 58) * 0.4 + Math.random() * 6; if (s <= bs) continue;
      const q = by.get(key(2 * c.x - p.x, 2 * c.z - p.z)); if (!q || !clear(p) || !clear(q) || seen(p, q, EYE, BODY) || seen(q, p, EYE, BODY) || seen(p, q, EYE2, BODY2) || seen(q, p, EYE2, BODY2)) continue;
      bs = s; best = [p, q];
    }
    return best;
  };

  // ================================================================ the shapes
  // Everything is drawn through the levels' own mason (levelgen.js LG.mason: stones with their arrises off, broken corners, damp and moss by
  // where they stand), so it comes out as one mesh for each material of the room. A brush (brush below) puts a piece's own measures - a along
  // it, b across, y up - to its place in the room; a quarter turn at a time, so that the boxes that stop you turn with it exactly.
  // The boxes are laid by the shapes themselves (hit), each beside the stones it stands for.
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const GEO = {};
  const geo = (k, f) => { let g = GEO[k]; if (!g) { g = GEO[k] = f(); g.userData.shared = true; } return g; };
  const G_CYL = () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 14, 1)), G_DRUM = () => geo('drum', () => new THREE.CylinderGeometry(1, 1, 1, 22, 1)), G_ROD = () => geo('rod', () => new THREE.CylinderGeometry(1, 1, 1, 7, 1));
  const G_OCT = () => geo('oct', () => { const g = new THREE.CylinderGeometry(1 / Math.cos(PI / 8), 1 / Math.cos(PI / 8), 1, 8, 1).toNonIndexed(); g.rotateY(PI / 8); g.computeVertexNormals(); return g; });
  const G_CONE = () => geo('cone', () => new THREE.CylinderGeometry(0.05, 1, 1, 9, 1)), G_SPH = () => geo('sph', () => new THREE.SphereGeometry(1, 14, 9)), G_TOR = () => geo('tor', () => new THREE.TorusGeometry(1, 0.09, 7, 26)), G_LINK = () => geo('link', () => new THREE.TorusGeometry(1, 0.24, 6, 12));
  const G_RB = () => (G.Props.PG && G.Props.PG.rbox) || geo('box', () => new THREE.BoxGeometry(1, 1, 1)), G_DODE = () => (G.Props.PG && (G.Props.PG.dodeW || G.Props.PG.dode)) || geo('dode', () => new THREE.DodecahedronGeometry(1, 0));
  // a rough block of rock, longer up than wide: its faces hewn, its head aslant (k: which of three)
  const G_STAND = (k) => geo('stand' + k, () => {
    const g = new THREE.CylinderGeometry(0.62, 1, 1, 7, 5).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = (a, b) => hash(Math.round(x * 50) * 31 + Math.round(z * 50) * 7 + Math.round(y * 50) * 131 + a, k * 17 + b) - 0.5, e = Math.hypot(x, z) > 0.01 ? 1 : 0, v = y + 0.5; p.setXYZ(i, x * (1 + 0.26 * h(1, 2) * e) + 0.1 * v * (k - 1), y + (v > 0.98 ? -0.17 * (0.5 + 0.55 * (k === 1 ? z : x)) - 0.04 * e : v > 0.02 ? 0.07 * h(3, 4) : 0), z * (0.82 + 0.26 * h(5, 6) * e)); }
    g.computeVertexNormals(); return g;
  });
  // a drum broken off: its top a slant with steps in it (k: which of three breaks)
  const G_CUT = (k) => geo('cut' + k, () => { const g = new THREE.CylinderGeometry(1, 1, 1, 22, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { const x = p.getX(i), z = p.getZ(i); p.setY(i, 0.5 - 0.34 * clamp(0.5 + x * 0.5 + 0.22 * Math.sin(z * 5 + k * 2) + 0.12 * Math.sin(x * 9 + k), 0, 1)); } const q = g.toNonIndexed(); q.computeVertexNormals(); return q; });
  // a round of a rough barrel's staves or a basket: twelve sides, a little belly
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

  function brush(M, cols, p, y0) {
    const r = p.r & 3, C = [1, 0, -1, 0][r], S = [0, 1, 0, -1][r], s = p.s | 0;
    const X = (a, b) => p.x + a * C - b * S, Z = (a, b) => p.z + a * S + b * C;
    const q = { M, r, y0, X, Z, h: (k) => hash(s, k) };
    const wood = (mk) => mk === 'wood' || mk === 'woodDark';
    // (wood keeps to its own brown: the colour laid on it mostly its lightness)
    const opt = (mk, o) => { const c = Object.assign({ gy: y0, top: y0 + 3.2, n: 0.008, chip: 0.22, chipS: 0.06, uv: 1.5 }, o), t = c.tint; if (t && wood(mk)) { const g = t[0] * 0.35 + t[1] * 0.45 + t[2] * 0.2; c.tint = t.map((v) => g + (v - g) * 0.3); } return c; };
    // (a stone's own shade: v its brightness, c a colour laid on it, k its number)
    q.t = (k, v, c) => { const f = (v || 0.9) * (0.88 + 0.2 * hash(s, k * 7 + 3)), w = (hash(s, k * 5 + 1) - 0.5) * 0.05, e = c || [1, 1, 1]; return [f * (1 + w) * e[0], f * e[1], f * (1 - w) * e[2]]; };
    // what stops you, and what it is of
    // (shot: shots and sight alone. What stands a hand out of a wall - its props, a rail, a pilaster - stops them, and whoever runs along the
    // wall is not caught on it)
    q.hit = (a0, ya, b0, a1, yb, b1, surf, shot) => { const xa = X(a0, b0), xb = X(a1, b1), za = Z(a0, b0), zb = Z(a1, b1); if (Math.abs(a1 - a0) > 0.02 && Math.abs(b1 - b0) > 0.02 && yb - ya > 0.02) cols.push([Math.min(xa, xb), y0 + ya, Math.min(za, zb), Math.max(xa, xb), y0 + yb, Math.max(za, zb), surf || 'stone', shot ? 1 : 0]); };
    // (round: a cross of two boxes, as World.roundCollider)
    q.round = (a, b, rd, ya, yb, surf) => { q.hit(a - rd * 0.92, ya, b - rd * 0.5, a + rd * 0.92, yb, b + rd * 0.5, surf); q.hit(a - rd * 0.5, ya, b - rd * 0.92, a + rd * 0.5, yb, b + rd * 0.92, surf); };
    // (closer: three, nowhere more than a twelfth of its radius off it)
    q.disc = (a, b, rd, ya, yb, surf) => { for (const [u, v] of [[0.955, 0.51], [0.765, 0.765], [0.51, 0.955]]) q.hit(a - rd * u, ya, b - rd * v, a + rd * u, yb, b + rd * v, surf); };
    q.hits = (L, surf) => { for (const c of L) q.hit(c[0], c[1], c[2], c[3], c[4], c[5], surf); };
    // (the same lying along a)
    q.lie = (a0, a1, y, b, rd, surf) => { for (const [u, v] of [[0.955, 0.51], [0.765, 0.765], [0.51, 0.955]]) q.hit(a0, y - rd * u, b - rd * v, a1, y + rd * u, b + rd * v, surf); };
    // (any one shape standing, put down as geo does: cut across at heights Y, as many boxes as n says, 1 to 3, to each stretch between them)
    q.rind = (g, at, sz, rot, Y, n) => {
      const p = g.attributes.position, V = []; _m.compose(_v.set(at[0], at[1], at[2]), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], 'YXZ')), _s.set(sz[0], sz[1], sz[2])); for (let i = 0; i < p.count; i++) V.push(new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(_m));
      for (let k = 0; k + 1 < Y.length; k++) {
        const y = (Y[k] + Y[k + 1]) / 2, c = [9, 9, -9, -9], G2 = []; for (let i = 0; i + 2 < V.length; i += 3) for (let e = 0; e < 3; e++) { const A = V[i + e], B = V[i + (e + 1) % 3]; if ((A.y < y) === (B.y < y)) continue; const t = (y - A.y) / (B.y - A.y), a = lerp(A.x, B.x, t), b = lerp(A.z, B.z, t); G2.push([a, b]); c[0] = Math.min(c[0], a); c[1] = Math.min(c[1], b); c[2] = Math.max(c[2], a); c[3] = Math.max(c[3], b); }
        // (how far it goes along one way at e off the middle of the other, to both sides, the mean of them)
        const chord = (w, at, e) => { const l = [0, 0]; for (const f of [-1, 1]) { let lo = 9, hi = -9; for (let i = 0; i + 1 < G2.length; i += 2) { const p = G2[i], r = G2[i + 1], z = at + f * e, u = p[1 - w] - z, v = r[1 - w] - z; if ((u < 0) === (v < 0)) continue; const x = lerp(p[w], r[w], u / (u - v)); lo = Math.min(lo, x); hi = Math.max(hi, x); } l[0] += lo / 2; l[1] += hi / 2; } return l; };
        if (c[2] < c[0]) continue; const a = (c[0] + c[2]) / 2, b = (c[1] + c[3]) / 2, ra = (c[2] - c[0]) / 2, rb = (c[3] - c[1]) / 2; for (const [u, v] of n[k] > 2 ? [[0.955, 0.51], [0.765, 0.765], [0.51, 0.955]] : n[k] > 1 ? [[0.94, 0.55], [0.55, 0.94]] : [[0.84, 0.84]]) { const A = chord(0, b, rb * Math.sqrt(1 - u * u)), B = chord(1, a, ra * Math.sqrt(1 - v * v)); q.hit(A[0], Y[k], B[0], A[1], Y[k + 1], B[1]); }
      }
    };
    q.oval = (a, b, ra, rb, ya, yb, surf) => { q.hit(a - ra * 0.92, ya, b - rb * 0.5, a + ra * 0.92, yb, b + rb * 0.5, surf); q.hit(a - ra * 0.5, ya, b - rb * 0.92, a + ra * 0.5, yb, b + rb * 0.92, surf); };
    q.hexa = (mk, P, ch, o) => {
      const Q = P.map((c) => [X(c[0], c[2]), y0 + c[1], Z(c[0], c[2])]), n0 = M.g[mk] ? M.g[mk].p.length / 3 : 0; M.hexa(mk, Q, ch, opt(mk, o)); if (wood(mk)) grain(M.g[mk], n0, Q);
    };
    // (the grain runs the length of a timber, whichever way it lies: its faces' picture turned to it)
    const grain = (B, n0, Q) => {
      let L = 0, g = [0, 1, 0]; for (const k of [1, 2, 4]) { const d = [Q[k][0] - Q[0][0], Q[k][1] - Q[0][1], Q[k][2] - Q[0][2]], l = Math.hypot(d[0], d[1], d[2]); if (l > L) { L = l; g = [d[0] / l, d[1] / l, d[2] / l]; } }
      const u0 = hash(n0, s), v0 = hash(n0, s + 1);
      for (let i = n0, e = B.p.length / 3; i < e; i++) { const j = i * 3, nx = B.n[j], ny = B.n[j + 1], nz = B.n[j + 2]; let ax = ny * g[2] - nz * g[1], ay = nz * g[0] - nx * g[2], az = nx * g[1] - ny * g[0]; const l = Math.hypot(ax, ay, az); if (l < 0.5) continue; const x = B.p[j], y = B.p[j + 1], z = B.p[j + 2]; B.u[i * 2] = (x * ax + y * ay + z * az) / l / 1.5 + u0; B.u[i * 2 + 1] = (x * g[0] + y * g[1] + z * g[2]) / 1.5 + v0; }
    };
    q.box = (mk, a0, ya, b0, a1, yb, b1, ch, o) => q.hexa(mk, [[a0, ya, b0], [a1, ya, b0], [a0, yb, b0], [a1, yb, b0], [a0, ya, b1], [a1, ya, b1], [a0, yb, b1], [a1, yb, b1]], ch, o);
    // (a block square on plan, its half widths below and above)
    q.sq = (mk, a, b, h0, ya, h1, yb, ch, o) => q.hexa(mk, [[a - h0, ya, b - h0], [a + h0, ya, b - h0], [a - h1, yb, b - h1], [a + h1, yb, b - h1], [a - h0, ya, b + h0], [a + h0, ya, b + h0], [a - h1, yb, b + h1], [a + h1, yb, b + h1]], ch, o);
    // (a block turned by ry and leaning: la of a metre along a for each metre up, lb along b)
    q.blk = (mk, a, ya, b, ha, yb, hb, ry, ch, o, la, lb) => { const c = Math.cos(ry || 0), t = Math.sin(ry || 0), P = []; for (let k = 0; k < 8; k++) { const u = k & 1 ? ha : -ha, w = k & 4 ? hb : -hb, up = k & 2 ? yb - ya : 0; P.push([a + u * c - w * t + (la || 0) * up, ya + up, b + u * t + w * c + (lb || 0) * up]); } q.hexa(mk, P, ch, o); };
    // any shape, at (a, y, b), its size, turned (rx, ry, rz) in the piece's own frame
    q.geo = (mk, g, at, sz, rot, o) => { _q2.setFromAxisAngle(UP, -r * PI / 2); _q.setFromEuler(_e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0, 'YXZ')).premultiply(_q2); _m.compose(_v.set(X(at[0], at[2]), y0 + at[1], Z(at[0], at[2])), _q, _s.set(sz[0], sz[1], sz[2])); M.geo(mk, g, _m, opt(mk, Object.assign({ world: true, uv: 1 }, o))); };
    // a round bar from A to B, a squared beam from A to B (w across, h deep; brk: its far end broken off ragged)
    const D1 = new THREE.Vector3(), Q1 = new THREE.Quaternion();
    q.rod = (mk, A, B, rd, o) => { D1.set(X(B[0], B[2]) - X(A[0], A[2]), B[1] - A[1], Z(B[0], B[2]) - Z(A[0], A[2])); const l = D1.length() || 1; Q1.setFromUnitVectors(UP, D1.divideScalar(l)); _m.compose(_v.set((X(A[0], A[2]) + X(B[0], B[2])) / 2, y0 + (A[1] + B[1]) / 2, (Z(A[0], A[2]) + Z(B[0], B[2])) / 2), Q1, _s.set(rd, l, rd)); M.geo(mk, (o && o.g) || G_ROD(), _m, opt(mk, Object.assign({ world: !wood(mk), uv: 1, one: true, su: Math.max(0.2, rd * 4), sv: l / 1.5 }, o))); };
    q.beam = (mk, A, B, w, h, o) => {
      const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
      let sx = -d[2], sz = d[0], m = Math.hypot(sx, sz); if (m < 0.01) { sx = 0; sz = 1; m = 1; } sx /= m; sz /= m;
      const ux = -sz * d[1], uy = sz * d[0] - sx * d[2], uz = sx * d[1], P = [];
      for (let k = 0; k < 8; k++) { const E = k & 1 ? B : A, up = (k & 2 ? 0.5 : -0.5) * h, si = (k & 4 ? 0.5 : -0.5) * w, bk = o && o.brk && k & 1 ? o.brk * (hash(s, k * 13 + Math.round(A[0] * 9 + A[1] * 5)) - 0.75) : 0; P.push([E[0] + d[0] * bk + sx * si + ux * up, E[1] + d[1] * bk + uy * up, E[2] + d[2] * bk + sz * si + uz * up]); }
      q.hexa(mk, P, 0.012, Object.assign({ chip: 0.12, chipS: 0.03, uv: 1.2 }, o));
    };
    // broken rock as the crags are made of (terrain.js lumpForm), its boxes fitted to it as theirs are
    q.lump = (v, a, y, b, sa, sy, sb, ry, o) => {
      const T = G.Terrain, F = T.lumpForm(v, M.lo || Math.max(sa, sy, sb) < 0.6), mk = (o && o.mk) || 'rock', t = q.t(v + Math.round(a * 11), (o && o.v) || 1, o && o.c), L = o && o.lean ? o.lean : [0, 0], at = [a, y + sy * 0.55, b], sz = [sa, sy, sb], rot = [L[0], ry || 0, L[1]], u = { uv: 2 };
      if (F.old) q.geo(mk, F.old, at, sz, rot, Object.assign({ tint: [t[0] * 0.92, t[1] * 0.92, t[2] * 0.9] }, u));
      if (F.fresh) q.geo(mk, F.fresh, at, sz, rot, Object.assign({ tint: [t[0] * 1.12, t[1] * 1.12, t[2] * 1.14] }, u));
      if (F.top) q.geo(mk, F.top, at, sz, rot, Object.assign({ tint: M.out && mk === 'rock' ? [t[0] * 0.78, t[1] * 0.88, t[2] * 0.6] : [t[0] * 0.95, t[1] * 0.95, t[2] * 0.93] }, u));
      if (o && o.soft) return;
      _m.compose(_v.set(at[0], at[1], at[2]), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], 'YXZ')), _s.set(sa, sy, sb));
      for (const c of T.lumpBoxes(v, _m)) if (c[4] > 0.3) q.hit(c[0], Math.max(0, c[1]), c[2], c[3], c[4], c[5], mk === 'ice' ? 'ice' : 'stone');
    };
    q.sub = (a, b, tr, ds) => brush(M, cols, { x: X(a, b), z: Z(a, b), r: (r + (tr || 0)) & 3, s: s + (ds || 0) }, y0);
    return q;
  }

  // ---------------- what stops you, from the stones drawn
  // L: [a0, y0, b0, a1, y1, b1] of each stone (or of what is like one). Two that touch are made one where their other sides lie alike - each
  // side then the middle of those it stands for - the most alike first, as long as none is moved more than 2 cm; and on from there, those that
  // cost least, until there are no more than most of them. cut: [along, across] so much off the corners of each, two boxes in a cross for it (what
  // is hewn or weathered round has none to stand out at)
  function snug(q, L, most, surf, cut, ins) {
    const N = []; for (const c of L) if (c[3] - c[0] > 0.03 && c[4] - c[1] > 0.03 && c[5] - c[2] > 0.03) { const v = c.slice(0, 6); if (v[1] < 0.03) v[1] = 0; N.push({ w: (v[3] - v[0]) * (v[4] - v[1]) * (v[5] - v[2]), v, lo: v, hi: v }); }
    const J = { e: 0, harm: 0, x: 0 };
    // (how far a side is moved by it at the most, and that by its length)
    const D = new Float64Array(6), join = (p, r) => {
      const a = p.v, b = r.v; J.e = 99; for (let x = 0; x < 3; x++) {
        if (Math.max(a[x], b[x]) - Math.min(a[x + 3], b[x + 3]) > 0.08) continue; let e = 0, h = 0;
        for (let s = 0; s < 6 && e < J.e; s++) if (s % 3 !== x) { const m = (a[s] * p.w + b[s] * r.w) / (p.w + r.w), d = D[s] = Math.max(p.hi[s] - m, r.hi[s] - m, m - p.lo[s], m - r.lo[s]); if (d > e) e = d; }
        if (e >= J.e) continue; for (let s = 0; s < 6; s++) if (s % 3 !== x) h += (D[s] > 0.03 ? Math.pow(D[s] - 0.03, 1.4) : 0) + 0.05 * D[s];
        J.e = e; J.x = x; J.harm = h * (Math.max(a[x + 3], b[x + 3]) - Math.min(a[x], b[x]));
      }
      return J.e < 99;
    };
    // (each keeps the best of those after it, its key: under nought for a side moved 2 cm at the most, else the harm. A few hundred stones: all pairs
    // gone through again for each two made one took a second)
    const n = N.length, gone = new Uint8Array(n), key = new Float64Array(n), to = new Int32Array(n); let left = n;
    const cost = (i, j) => (join(N[i], N[j]) ? (J.e <= 0.02 ? J.e - 1 : J.harm) : 1e9), row = (i) => { let b = 1e9, t = -1; for (let j = i + 1; j < n; j++) if (!gone[j]) { const c = cost(i, j); if (c < b) { b = c; t = j; } } key[i] = b; to[i] = t; };
    for (let i = 0; i < n; i++) row(i);
    for (;;) {
      let bi = -1, b = 1e9; for (let i = 0; i < n; i++) if (!gone[i] && to[i] >= 0 && key[i] < b) { b = key[i]; bi = i; }
      if (bi < 0 || (b >= 0 && left <= most)) break; const bj = to[bi], p = N[bi], r = N[bj], v = [], lo = [], hi = []; join(p, r); const bx = J.x;
      for (let s = 0; s < 6; s++) if (s % 3 === bx) v[s] = lo[s] = hi[s] = (s < 3 ? Math.min : Math.max)(p.v[s], r.v[s]); else { v[s] = (p.v[s] * p.w + r.v[s] * r.w) / (p.w + r.w); lo[s] = Math.min(p.lo[s], r.lo[s]); hi[s] = Math.max(p.hi[s], r.hi[s]); }
      N[bi] = { w: p.w + r.w, v, lo, hi }; gone[bj] = 1; left--; row(bi);
      for (let i = 0; i < bj; i++) { if (gone[i] || i === bi) continue; if (to[i] === bi || to[i] === bj) { row(i); continue; } if (i < bi) { const c = cost(i, bi); if (c < key[i] || (c === key[i] && c < 1e9 && bi < to[i])) { key[i] = c; to[i] = bi; } } }
    }
    for (let i = n; i--;) if (gone[i]) N.splice(i, 1);
    // (an end that nothing stands against, or that stands up over what does, is let in a little, its arris being worn; one that is hidden goes on into
    // its neighbour: no slit between the two)
    const ia = ins ?? 0.02, ib = ia, E = N.map(({ v }) => [0, 3].map((s) => { let h = v[4] - v[1]; for (const { v: u } of N) if (u !== v && Math.abs(v[s] - u[3 - s]) < 0.1 && Math.min(v[5], u[5]) - Math.max(v[2], u[2]) > 0.05) h -= Math.max(0, Math.min(v[4], u[4]) - Math.max(v[1], u[1])); return h > 0.12; }));
    const B = N.map(({ v }) => [2, 5].map((s) => N.every(({ v: u }) => u === v || Math.abs(v[s] - u[7 - s]) > 0.1 || Math.min(v[3], u[3]) - Math.max(v[0], u[0]) < 0.05)));
    N.forEach(({ v }, i) => {
      const [e0, e1] = E[i], [f0, f1] = B[i], a0 = v[0] + (e0 ? ia : -0.03), a1 = v[3] - (e1 ? ia : -0.03), b0 = v[2] + (f0 ? ib : 0), b1 = v[5] - (f1 ? ib : 0), t = v[4];
      if (!cut || !(e0 || e1)) q.hit(a0, v[1], b0, a1, t, b1, surf); else { q.hit(a0 + (e0 ? cut[0] : 0), v[1], b0, a1 - (e1 ? cut[0] : 0), t, b1, surf); q.hit(e0 ? a0 : (a0 + a1) / 2, v[1], b0 + cut[1], e1 ? a1 : (a0 + a1) / 2, t, b1 - cut[1], surf); }
    });
  }

  // ---------------- the ways of building that most of them share
  // masonry in courses, from a0 to a1 along, b0..b1 through; steps: [from, to, how high] one beside the other, so a wall broken down is stairs
  // of stones; holes [from, to, bottom, top] right through it. o: mk, ch (a course), L (a stone's least and most length), v (brightness),
  // arr (its arrises), n (how uneven), chip, prud (how far stones stand out), surf
  function coursed(q, a0, a1, b0, b1, steps, o) {
    const ch = o.ch, mk = o.mk, L = o.L, HO = (o.holes || []).map((h) => [h[0], h[1], Math.round(h[2] / ch) * ch, Math.round(h[3] / ch) * ch]);
    const ST = steps.map((s) => [Math.max(a0, s[0]), Math.min(a1, s[1]), Math.max(1, Math.round(s[2] / ch))]).filter((s) => s[1] - s[0] > 0.05), nC = Math.max(...ST.map((s) => s[2]));
    const top = (a) => { for (const s of ST) if (a >= s[0] - 1e-6 && a <= s[1] + 1e-6) return s[2]; return 0; };
    let n = 0; const B = [];   // (B: its stones as they stop you: those of a course under another as one, those with nothing on them each at its own height)
    for (let k = 0; k < nC; k++) {
      const y = k * ch, yb = y + ch; let R = [];
      for (const s of ST) if (s[2] > k) { const l = R[R.length - 1]; if (l && s[0] - l[1] < 0.02) l[1] = s[1]; else R.push([s[0], s[1]]); }
      for (const h of HO) if (h[2] < yb - 0.01 && h[3] > y + 0.01) { const N = []; for (const r of R) { if (h[1] <= r[0] || h[0] >= r[1]) { N.push(r); continue; } if (h[0] - r[0] > 0.05) N.push([r[0], h[0]]); if (r[1] - h[1] > 0.05) N.push([h[1], r[1]]); } R = N; }
      for (const [r0, r1] of R) {
        // (the end of a course that stands free wanders a little; the wall's own ends and the sides of a hole are plumb)
        const free = (e) => Math.abs(e - a0) > 0.02 && Math.abs(e - a1) > 0.02 && !HO.some((h) => Math.abs(h[0] - e) < 0.02 || Math.abs(h[1] - e) < 0.02);
        // (its heart, dark, a little in from every face: nothing is seen through between the stones)
        if (r1 - r0 > 0.3) q.box(mk, r0 + (free(r0) ? 0.14 : 0.04), y, b0 + 0.06, r1 - (free(r1) ? 0.14 : 0.04), yb - (k === nC - 1 || ST.some((e) => e[2] === k + 1 && e[0] < r1 && e[1] > r0) ? 0.16 : 0), b1 - 0.06, 0, { tint: [0.3, 0.29, 0.28], n: 0, chip: 0 });
        const s0 = r0 + (free(r0) ? (q.h(k * 17 + 5) - 0.5) * 0.2 : 0), s1 = r1 + (free(r1) ? (q.h(k * 19 + 9) - 0.5) * 0.2 : 0);
        let a = s0, i = 0;
        while (a < s1 - 0.02) {
          let e = a + lerp(L[0], L[1], q.h(n * 3 + 11)) * (i === 0 && k % 2 ? 0.55 : 1); if (s1 - e < L[0] * 0.5) e = s1;
          const m = (a + e) / 2, up = Math.max(top(a + 0.04), top(m), top(e - 0.04)) <= k + 1 && k > 0, g = 0.004, pr = (q.h(n + 71) - 0.5) * 2 * (o.prud ?? 0.014), c = { tint: q.t(n, o.v, o.c), n: o.n ?? 0.008, chip: up ? 0.45 : o.chip ?? 0.12, chipS: up ? 0.08 : 0.06, uv: o.uv || 1.5 };
          if (up && e - a > 0.3 && b1 - b0 > 0.5 && q.h(n + 33) < 0.55) {   // (at the top of what is left: a bed of two stones side by side, one lower or half gone)
            const bm = lerp(b0, b1, 0.35 + 0.3 * q.h(n + 41)), d0 = 0.13 * q.h(n + 43), d1 = 0.13 * q.h(n + 47); if (o.snow) B.push([a, y, b0, e, yb + o.snow, b1]); else B.push([a, y, b0, e, yb - d0, bm], [a, y, bm, e, yb - d1, b1]);
            q.box(mk, a + g, y + g, b0 - pr, e - g, yb - g - d0, bm - g, o.arr ?? 0.02, c); q.box(mk, a + g, y + g, bm + g, e - g, yb - g - d1, b1 + pr, o.arr ?? 0.02, Object.assign({}, c, { tint: q.t(n + 500, o.v, o.c) }));
          } else { const d = up ? 0.05 * q.h(n + 51) : 0; q.box(mk, a + g, y + g, b0 - pr, e - g, yb - g - d, b1 + pr, o.arr ?? 0.02, c); B.push([a, y, b0, e, up && o.snow ? yb + o.snow : yb - d, b1]); }
          a = e; i++; n++;
        }
      }
    }
    snug(q, B, 2 * (ST.filter((s, i) => !i || s[2] !== ST[i - 1][2]).length + 3 * HO.length) - (o.spare || 0) + (o.more || 0), o.surf, null, o.inset);
    return (a) => top(a) * ch;
  }
  // long stones laid along a top, standing out over both faces; ridge: weathered up to the middle; gap: the chance that one is gone
  function capping(q, a0, a1, y, b0, b1, th, o) {
    const ov = o.over ?? 0.06, L = o.L || [0.8, 1.3], rg = o.ridge || 0, BX = []; let a = a0, i = 0;
    while (a < a1 - 0.03) {
      let e = a + lerp(L[0], L[1], q.h(i * 7 + (o.k || 0) + 201)); if (a1 - e < L[0] * 0.5) e = a1;
      const g = 0.005, lost = o.gap && q.h(i + (o.k || 0) + 231) < o.gap, tw = o.gap ? (q.h(i + 241) - 0.5) * 0.07 : 0, c = { tint: q.t(i + 220 + (o.k || 0), o.v ?? 0.98, o.c), chip: 0.35, chipS: 0.06, uv: 1.4 };
      if (!lost) {
        const A = a + g, B = e - g, f = b0 - ov, k = b1 + ov, m = (b0 + b1) / 2, w = (b1 - b0) * 0.16;
        if (rg) { q.hexa(o.mk || 'trim', [[A, y, f], [B, y, f], [A, y + th - rg, f], [B, y + th - rg, f], [A, y, k], [B, y, k], [A, y + th - rg, k], [B, y + th - rg, k]], 0.015, c); q.hexa(o.mk || 'trim', [[A, y + th - rg - 0.003, f + 0.02], [B, y + th - rg - 0.003, f + 0.02], [A, y + th, m - w], [B, y + th, m - w], [A, y + th - rg - 0.003, k - 0.02], [B, y + th - rg - 0.003, k - 0.02], [A, y + th, m + w], [B, y + th, m + w]], 0, c); }
        else q.blk(o.mk || 'trim', (A + B) / 2, y, m, (B - A) / 2, y + th, (k - f) / 2, tw, 0.022, c);
        BX.push([a, y, b0 - ov + 0.01, e, y + th - rg * 0.6, b1 + ov - 0.01]);
      }
      a = e; i++;
    }
    snug(q, BX, BX.length, o.surf);
  }
  // what has come down lies at its foot: small enough to walk over, nothing that stops you
  function litter(q, a0, a1, b0, b1, n, o) {
    o = o || {}; const sz = o.s || 1;
    for (let i = 0; i < n; i++) {
      const k = i * 11 + (o.k || 0) + 301, a = lerp(a0, a1, q.h(k)), b = lerp(b0, b1, q.h(k + 1)), s = (0.07 + 0.13 * q.h(k + 2) * q.h(k + 3)) * sz, mk = o.mk || 'block', t = q.t(k, o.v ?? 0.82, o.c);
      if (q.h(k + 4) < 0.5) q.blk(mk, a, -0.02, b, s * 1.4, s * 1.1, s, q.h(k + 5) * PI, 0.012, { tint: t, n: 0.012, chip: 0.6, chipS: 0.04 }, (q.h(k + 6) - 0.5) * 0.5, (q.h(k + 7) - 0.5) * 0.5);
      else q.geo(mk, G_DODE(), [a, s * 0.45, b], [s, s * 0.7, s * 0.9], [q.h(k + 5) * 3, q.h(k + 6) * 6, 0], { tint: t, uv: 1.2 });
    }
  }
  // a square pier: plinth, moulding, shaft in courses; its head whole (cap) or broken off. s: the shaft's width
  function pier(q, o) {
    const s = o.s, h = o.h, mk = o.mk, tr = o.tr || 'trim', w = s / 2, b = w + 0.16, ch = o.ch || 0.56, v = o.v ?? 0.9, shaft0 = 0.56, end = o.cap ? h - 0.46 : h;
    q.sq(tr, 0, 0, b, -0.01, b, 0.4, 0.03, { tint: q.t(1, v), chip: 0.3 }); q.sq(tr, 0, 0, b - 0.03, 0.4, w + 0.03, shaft0, 0.012, { tint: q.t(2, v), chip: 0 });
    q.hit(-b + 0.02, 0, -b + 0.02, b - 0.02, 0.44, b - 0.02);
    const n = Math.max(1, Math.round((end - shaft0) / ch)), c = (end - shaft0) / n, B = [], Q = [end - c, end - c, end - c, end - c], i0 = w - 0.012 + (o.out ? o.out - 0.01 : 0); const yt = o.cap ? end + 0.07 : end - c, ic = i0 - 0.04; if (o.out) q.hits([[-i0, 0.44, -ic, i0, yt, ic], [-ic, 0.44, -i0, ic, yt, i0]]); else q.hit(-i0, 0.44, -i0, i0, yt, i0);
    for (let k = 0; k < n; k++) {
      const ya = shaft0 + k * c, yb = ya + c, d = (q.h(k + 20) - 0.5) * 0.014, e = { tint: q.t(k + 4, v), chip: 0.28, chipS: 0.07, uv: 1.6 };
      if (!o.cap && k >= n - 2) {   // (the courses it broke at: four stones each, some gone)
        for (const sa of [-1, 1]) for (const sb of [-1, 1]) { const j = k * 9 + (sa + 1) + (sb + 1) * 2; if (k === n - 1 && q.h(j + 60) < 0.45) continue; const top = yb - (k === n - 1 ? 0.2 * q.h(j + 61) : 0) - 0.003; if (k === n - 1) Q[(sa + 1) / 2 + sb + 1] = top; if (k === n - 1) B.push([sa < 0 ? -w : 0, ya, sb < 0 ? -w : 0, sa < 0 ? 0 : w, top, sb < 0 ? 0 : w]); q.box(mk, sa < 0 ? -w - d : 0.004, ya + 0.003, sb < 0 ? -w - d : 0.004, sa < 0 ? -0.004 : w + d, top, sb < 0 ? -0.004 : w + d, 0.025, Object.assign(e, { tint: q.t(j + 70, v), chip: 0.6, n: 0.014 })); }
      } else q.sq(mk, 0, 0, w + d, ya + 0.003, w + d, yb - 0.003, 0.03, e);
    }
    if (!o.cap) { snug(q, B, 2, 'stone', null, 0.02 - (o.out || 0)); return Q; }
    q.sq(tr, 0, 0, w + 0.02, end, b - 0.05, end + 0.14, 0.012, { tint: q.t(80, v), chip: 0 }); q.sq(tr, 0, 0, b, end + 0.14, b, h, 0.03, { tint: q.t(81, v), chip: 0.35 }); q.hit(-b + 0.01, end + 0.07, -b + 0.01, b - 0.01, h, b - 0.01);
  }
  // a round column: a square plinth, a roll, drums, the last broken off aslant. o.g: its drums' shape (an octagon)
  function column(q, o) {
    const R = o.r, h = o.h, mk = o.mk, tr = o.tr || 'trim', b = R + 0.2, dh = o.ch || 0.72, v = o.v ?? 0.95, g = o.g || G_DRUM(), y0 = 0.52;
    q.sq(tr, 0, 0, b, -0.01, b, 0.3, 0.03, { tint: q.t(1, v), chip: 0.35 }); q.geo(tr, g, [0, 0.36, 0], [R + 0.12, 0.13, R + 0.12], null, { tint: q.t(2, v) }); q.geo(tr, g, [0, 0.47, 0], [R + 0.05, 0.1, R + 0.05], null, { tint: q.t(3, v) });
    const n = Math.max(1, Math.round((h - y0) / dh)), c = (h - y0) / n;
    q.hit(-b + 0.03, 0, -b + 0.03, b - 0.03, 0.325, b - 0.03); q.disc(0, 0, R * 0.985, 0.325, h - c * 0.34 + 0.02, o.surf);
    for (let k = 0; k < n; k++) { const d = (q.h(k + 20) - 0.5) * 0.05, last = k === n - 1, G1 = last ? G_CUT(k % 3) : g, at = [d, y0 + (k + 0.5) * c, d * 0.6], sz = [R * (last ? 0.99 : 1), c - 0.008, R * (last ? 0.99 : 1)], rot = [0, o.g ? 0 : q.h(k + 30) * 6, 0]; q.geo(mk, G1, at, sz, rot, { tint: q.t(k + 5, v), uv: 1.5 }); if (last) q.rind(G1, at, sz, rot, [h - c * 0.34 + 0.02, h - c * 0.2, h - c * 0.06], [1, 1]); }
  }
  // living rock with its face broken back: great rough blocks close on one another in courses, no two of a size (S: steps along it)
  function crag(q, a0, a1, b0, b1, S, o) {
    const BX = [], m = (b0 + b1) / 2, hb = (b1 - b0) / 2, v = (o && o.v) || 1, mk = (o && o.mk) || 'rock', cl = o && o.c; let k = (o && o.k) || 0;
    for (const [s0, s1, h] of S) {
      const L = s1 - s0; if (L < 0.1) continue; if (mk === 'rock') q.box('rock', s0 + 0.06, -0.02, b0 + 0.1, s1 - 0.06, h - 0.22, b1 - 0.1, 0, { tint: [0.34, 0.33, 0.32], n: 0, chip: 0 });
      const nr = Math.max(1, Math.round(h / 0.78)); let y = -0.04;
      for (let j = 0; j < nr; j++) {
        const y1 = j === nr - 1 ? h : (h * (j + 1)) / nr + (q.h(k + j * 3 + 7) - 0.5) * 0.16, w = 0.7 + 0.5 * q.h(k + j + 3), n = Math.max(1, Math.round(L / w)); let a = s0;
        for (let i = 0; i < n; i++, k++) {
          const e = i === n - 1 ? s1 : s0 + (L * (i + 1)) / n + (q.h(k + 11) - 0.5) * 0.3, in0 = 0.1 * q.h(k + 21) - 0.03, in1 = 0.1 * q.h(k + 31) - 0.03, d = () => (q.h(++K9) - 0.5) * 0.13, tp = j === nr - 1; let K9 = k * 16 + 600;
          const P = []; for (let c = 0; c < 8; c++) { const A = c & 1 ? e + 0.05 : a - 0.05, B = c & 4 ? b1 - in1 : b0 + in0, up = c & 2, bt = up ? 0.045 * (j + 1) / nr : 0; P.push([A + d() * 0.8, (up ? y1 + (tp ? -0.02 - 0.2 * q.h(++K9) : 0.05) : y - 0.05) + d() * 0.4, B + (c & 4 ? -bt : bt) + d() * 0.55]); }
          { const g = [0, 0, 0, 0, 0, 0]; for (let c = 0; c < 8; c++) for (let s = 0; s < 3; s++) g[s + (c & [1, 2, 4][s] ? 3 : 0)] += P[c][s] / 4; if (tp) { const am = (g[0] + g[3]) / 2, bm = (g[2] + g[5]) / 2, z = 0.25; for (const u of [0, 1]) for (const w of [0, 1]) { const Y = [0, 1, 2, 3].map((c) => P[2 + (c & 1) + (c & 2) * 2][1]), t = lerp(lerp(Y[u + 2 * w], Y[1 - u + 2 * w], z), lerp(Y[u + 2 - 2 * w], Y[3 - u - 2 * w], z), z); BX.push([u ? am : g[0], g[1], w ? bm : g[2], u ? g[3] : am, t, w ? g[5] : bm, w ? 2 : 5]); } } else BX.push(g); }
          q.hexa(mk, P, 0.05, { tint: q.t(k + 41, v, cl), n: 0.01, chip: 0.55, chipS: 0.16, uv: 2 }); a = e;
        }
        y = y1;
      }
    }
    // (its two faces each one plane, the middle of its stones': nothing to catch on for one who runs along it)
    for (const s of [2, 5]) { let A = 0, w = 0; for (const g of BX) if (g[6] !== s) { const e = (g[3] - g[0]) * (g[4] - g[1]); A += g[s] * e; w += e; } for (const g of BX) if (g[6] !== s) g[s] = A / w; }
    for (const g of BX) { g[1] += 0.06; g[4] -= 0.06; }
    snug(q, BX, (o && o.most) || (S.length > 1 ? S.length : 3), mk === 'ice' ? 'ice' : 'stone', o && o.whole ? null : [0.06, 0.14]);
    // (broken rock along its foot, both sides)
    const n = Math.round((a1 - a0) / 0.55); for (const f of [-1, 1]) for (let i = 0; i < n; i++) { const s = 0.09 + 0.12 * q.h(i * 3 + 700 + f); q.geo(mk, G_DODE(), [lerp(a0, a1, (i + q.h(i * 3 + 701 + f)) / n), s * 0.35, m + f * (hb + s * 0.3)], [s * 1.3, s * 0.8, s], [q.h(i + 702) * 3, q.h(i + 703) * 6, 0], { tint: q.t(i + 710, v * 0.92, cl) }); }
  }
  // a rusted chain hung from A to B with its slack
  function chain(q, A, B, sag, o) { const l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) + sag, n = Math.max(2, Math.round(l / 0.13)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; q.geo('iron', G_LINK(), [lerp(A[0], B[0], t), lerp(A[1], B[1], t) - sag * 4 * t * (1 - t), lerp(A[2], B[2], t)], [0.045, 0.075, 0.045], [0, i % 2 ? PI / 2 : 0, Math.atan2(B[0] - A[0], B[1] - A[1]) * -0.9], Object.assign({ tint: [0.6, 0.5, 0.42], one: true }, o)); } }

  // ================================================================ each field's own
  // F.st: its masonry. run: a stretch of its wall in steps; low: a stretch of low masonry; W P B L U: the kinds (HALF). What a field does not
  // give is made of its run and low by the ones here
  const H3 = 2.9;   // (a wall still standing)
  // a wall broken down from its high end: k of three falls of it
  function fall(q, a0, a1, H) {
    const f = [[1, 0.86, 0.6, 0.5, 0.28, 0.16], [1, 0.92, 0.48, 0.62, 0.34, 0.2], [0.94, 1, 0.74, 0.42, 0.42, 0.18]][Math.floor(q.h(401) * 3)], n = f.length, L = a1 - a0, e = [a0];
    for (let i = 1; i < n; i++) e.push(a0 + L * (i + (q.h(402 + i) - 0.5) * 0.5) / n); e.push(a1);
    return f.map((v, i) => [e[i], e[i + 1], H * v]);
  }
  const BASE = {
    run(q, a0, a1, b0, b1, steps, o) { return coursed(q, a0, a1, b0, b1, steps, Object.assign({}, this.st, o)); },
    low(q, a0, a1, b0, b1) { const th = 0.17; coursed(q, a0, a1, b0, b1, [[a0, a1, LOW - th]], Object.assign({}, this.st, { ch: (LOW - th) / 3 })); capping(q, a0, a1, LOW - th, b0, b1, th, { ridge: 0.05, mk: this.st.tr, over: 0.05 }); },
    W(q) { this.run(q, -2.2, 2.2, -0.44, 0.44, [[-2.2, 2.2, H3]]); },
    B(q) { this.run(q, -2.6, 2.6, -0.44, 0.44, fall(q, -2.6, 2.6, 2.6)); litter(q, 0.2, 2.9, -0.95, 0.95, 14, { mk: this.st.mk, s: 1.2 }); },
    L(q) { this.low(q, -1.75, 1.75, -0.42, 0.42); },
    U(q) { this.low(q, -1.1, 1.1, -0.8, 0.8); },
    // the ruin in the middle: the pillar, a wall off it either way, and from each wall's end a low arm back - a windmill's sails
    C(q) {
      this.P(q.sub(0, 0, 0, 5), 1);
      for (const t of [0, 2]) {
        const h = q.sub(0, 0, t, 9), w = this.arm || 0.42, e = this.edge || 0.55;
        this.run(h, -3.65, -e, -w, w, [[-3.65, -2.95, 1.75], [-2.95, -2.05, 2.5], [-2.05, -e, 2.85]], { mid: 1, more: this.more ?? 2 });
        this.low(h.sub(-3.65 + w, w + (2.85 - w) / 2, 1, 3), -(2.85 - w) / 2, (2.85 - w) / 2, -w, w);
        litter(h, -3.4, -1.0, 0.6, 2.2, 9, { mk: this.st.mk });
      }
    },
    M(q) { const w = this.arm || 0.42; for (const t of [0, 2]) this.low(q.sub(0, 0, t, 4), 0.5, 2.75, -w, w); this.run(q, -0.5, 0.5, -w - 0.08, w + 0.08, [[-0.5, 0.5, 2.1]], { mid: 1, more: 2 }); litter(q, -2.4, 2.4, -1.1, 1.1, 10, { mk: this.st.mk }); },
  };
  const MAKE = {};
  const field = (k, o) => { MAKE[k] = Object.assign(Object.create(BASE), o); };

  // ---------------- the graveyard: tall grave markers, the wall of a burial plot with its railing, table tombs
  field('grave', {
    st: { mk: 'block', tr: 'trim', ch: 0.36, L: [0.5, 0.95], v: 0.92 },
    // (an obelisk on a stepped base, its point gone)
    P(q, mid) {
      const v = 0.95; q.sq('block', 0, 0, 0.92, -0.01, 0.92, 0.26, 0.03, { tint: q.t(1, v) }); q.sq('block', 0, 0, 0.76, 0.26, 0.76, 0.52, 0.03, { tint: q.t(2, v) }); q.hits([[-0.9, 0, -0.89, 0.9, 0.24, 0.89], [-0.73, 0.24, -0.74, 0.73, 0.5, 0.74]]);
      q.sq('trim', 0, 0, 0.6, 0.52, 0.58, 1.6, 0.02, { tint: q.t(3, v) }); for (const [sa, sb] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = [sa * 0.6, sb * 0.6], hx = sa ? 0.03 : 0.4, hb = sb ? 0.03 : 0.4; q.box('trim', c[0] - hx, 0.68, c[1] - hb, c[0] + hx, 1.44, c[1] + hb, 0.012, { tint: q.t(4 + sa + sb * 2, 0.8), chip: 0.1 }); }
      q.sq('trim', 0, 0, 0.6, 1.6, 0.72, 1.72, 0.01, { tint: q.t(5, v), chip: 0 }); q.sq('trim', 0, 0, 0.72, 1.72, 0.7, 1.84, 0.02, { tint: q.t(6, v), chip: 0.4 }); q.hits([[-0.6, 0.5, -0.6, 0.6, 1.65, 0.6], [-0.69, 1.65, -0.69, 0.69, 1.82, 0.69]]);
      const y = [1.84, 2.42, 3.02, 3.62], w = [0.5, 0.45, 0.4, 0.34]; for (let k = 0; k < 3; k++) { q.sq('block', 0, 0, w[k], y[k], w[k + 1] + 0.005, y[k + 1] - 0.004, 0.022, { tint: q.t(8 + k, v), chip: 0.3 }); const e = (w[k] + w[k + 1]) / 2 - 0.005; q.hit(-e, y[k], -e, e, y[k + 1], e); }
      q.hexa('block', [[-0.33, 3.62, -0.33], [0.33, 3.62, -0.33], [-0.27, 4.1, -0.28], [0.2, 3.8, -0.26], [-0.33, 3.62, 0.33], [0.33, 3.62, 0.33], [-0.28, 4.02, 0.25], [0.18, 3.72, 0.24]], 0.02, { tint: q.t(12, v), chip: 0.6 }); q.hits([[-0.3, 3.5, -0.3, -0.11, 4, 0.21], [-0.32, 3.5, -0.31, 0.24, 3.77, 0.3]]);
      if (!mid) litter(q, -1.1, 1.1, -1.1, 1.1, 5);
    },
    // (the wall of a plot: a pitched coping, piers at its ends, a tablet let into each face)
    W(q) {
      const top = this.run(q, -2.2, 2.2, -0.34, 0.34, [[-2.2, 2.2, 2.52]]); capping(q, -1.6, 1.6, top(0), -0.34, 0.34, 0.26, { ridge: 0.14, over: 0.09, gap: 0.12 });
      for (const a of [-1.9, 1.9]) { q.box('trim', a - 0.36, -0.01, -0.5, a + 0.36, 0.34, 0.5, 0.03, { tint: q.t(20 + a, 0.95) }); q.box('block', a - 0.3, 0.34, -0.44, a + 0.3, 2.72, 0.44, 0.03, { tint: q.t(22 + a, 0.95), n: 0.012, uv: 1.8 }); q.box('trim', a - 0.37, 2.72, -0.51, a + 0.37, 2.86, 0.51, 0.03, { tint: q.t(24 + a, 0.98) }); q.hexa('trim', [[a - 0.33, 2.86, -0.47], [a + 0.33, 2.86, -0.47], [a - 0.06, 3.12, -0.08], [a + 0.06, 3.12, -0.08], [a - 0.33, 2.86, 0.47], [a + 0.33, 2.86, 0.47], [a - 0.06, 3.12, 0.08], [a + 0.06, 3.12, 0.08]], 0.01, { tint: q.t(26 + a, 0.98) }); q.hit(a - 0.35, 0, -0.485, a + 0.35, 0.34, 0.485, 'stone', 1); q.hits([[a - 0.29, 0, -0.43, a + 0.29, 2.72, 0.43], [a - 0.35, 2.72, -0.49, a + 0.35, 2.9, 0.49], [a - 0.19, 2.9, -0.27, a + 0.19, 3.05, 0.27]]); }
      for (const f of [-1, 1]) { const b = f * 0.35; q.box('trim', -0.72, 0.62, b - 0.03, 0.72, 1.98, b + 0.03, 0.02, { tint: q.t(30 + f, 0.86) }); q.box('trim', -0.6, 0.74, b + f * 0.035 - 0.012, 0.6, 1.86, b + f * 0.035 + 0.012, 0.005, { tint: q.t(31 + f, 0.72), chip: 0.05 }); q.box('trim', -0.84, 1.98, b - 0.07, 0.84, 2.1, b + 0.07, 0.02, { tint: q.t(33 + f, 0.95) }); q.box('trim', -0.8, 0.52, b - 0.06, 0.8, 0.62, b + 0.06, 0.02, { tint: q.t(35 + f, 0.9) }); }
      q.hit(-0.73, 0.52, -0.38, 0.73, 1.98, 0.38, 'stone', 1); q.hit(-0.83, 1.98, -0.41, 0.83, 2.09, 0.41, 'stone', 1);
    },
    // (its railing: a few bars still in the stone of the low end, bent)
    B(q) {
      const S = fall(q, -2.6, 2.6, 2.52), top = this.run(q, -2.6, 2.6, -0.4, 0.4, S); litter(q, 0, 2.9, -0.95, 0.95, 13, { s: 1.25 });
      for (let i = 0; i < 7; i++) { const a = 1.0 + i * 0.22, y = top(a) - 0.05, l = 0.35 + 0.5 * q.h(i + 450); if (a > 2.5 || q.h(i + 460) < 0.25) continue; const x = (q.h(i + 470) - 0.5) * 0.35, z = (q.h(i + 480) - 0.5) * 0.3; q.rod('iron', [a, y, 0], [a + x, y + l, z], 0.016, { tint: [0.55, 0.42, 0.34] }); q.geo('iron', G_CONE(), [a + x, y + l + 0.05, z], [0.03, 0.1, 0.03], null, { tint: [0.55, 0.42, 0.34], one: true }); }
      q.blk('trim', 1.9, -0.01, 0.72, 0.42, 0.15, 0.2, 0.4, 0.02, { tint: q.t(490, 0.95), chip: 0.5 }, 0.06, 0.05);
    },
    // (a table tomb: a plinth, a chest with panels and corner pillars, a slab over it cracked across)
    L(q) {
      const v = 0.92; q.box('block', -1.72, -0.01, -0.58, 1.72, 0.17, 0.58, 0.025, { tint: q.t(1, v) }); q.box('block', -1.46, 0.17, -0.4, 1.46, 1.03, 0.4, 0.01, { tint: q.t(2, 0.8), n: 0.004 });
      for (const f of [-1, 1]) { for (let i = 0; i < 4; i++) { const a = -1.47 + i * 0.98; q.box('trim', a - 0.1, 0.17, f * 0.4 - 0.07, a + 0.1, 1.03, f * 0.4 + 0.07, 0.015, { tint: q.t(5 + i + f * 4, v), chip: 0.2 }); } for (let i = 0; i < 3; i++) { const a = -0.98 + i * 0.98; q.box('trim', a - 0.3, 0.3, f * 0.41 - 0.025, a + 0.3, 0.92, f * 0.41 + 0.025, 0.012, { tint: q.t(15 + i + f * 4, 0.84), chip: 0.12 }); } q.box('trim', f * 1.47 - 0.05, 0.3, -0.28, f * 1.47 + 0.05, 0.92, 0.28, 0.012, { tint: q.t(25 + f, 0.84) }); }
      const c = -0.35 + 0.7 * q.h(40); for (const [a0, a1, d, k] of [[-1.72, c - 0.03, 0, 41], [c + 0.03, 1.72, 0.035, 42]]) { q.hexa('trim', [[a0, 1.03, -0.57], [a1, 1.03, -0.57], [a0, LOW - (k === 41 ? 0 : d), -0.57], [a1, LOW - (k === 41 ? d : 0), -0.57], [a0, 1.03, 0.57], [a1, 1.03 + 0, 0.57], [a0, LOW - (k === 41 ? 0 : d), 0.57], [a1, LOW - (k === 41 ? d : 0), 0.57]], 0.03, { tint: q.t(k, 0.98), chip: 0.5, chipS: 0.08 }); }
      q.hits([[-1.71, 0, -0.57, 1.71, 0.15, 0.57], [-1.55, 0.15, -0.44, 1.55, 1.06, 0.44], [-1.69, 1.06, -0.54, 1.69, 1.22, 0.54]]); litter(q, -1.6, 1.6, 0.65, 0.95, 4);
    },
    // (a short tomb with old headstones stacked against it)
    U(q) {
      const v = 0.92; q.box('block', -0.86, -0.01, -0.6, 0.86, 0.16, 0.6, 0.025, { tint: q.t(1, v) }); q.box('block', -0.74, 0.16, -0.48, 0.74, 1.05, 0.48, 0.02, { tint: q.t(2, 0.84), uv: 1.8 }); q.box('trim', -0.86, 1.05, -0.6, 0.86, LOW, 0.6, 0.035, { tint: q.t(3, 0.98), chip: 0.5 });
      q.hits([[-0.84, 0, -0.58, 0.84, 0.14, 0.58], [-0.72, 0.14, -0.46, 0.72, 1.09, 0.46], [-0.83, 1.09, -0.57, 0.83, 1.21, 0.57]]);
      const slab = (a, b, ry, ln, h, w, k) => { q.blk('trim', a, -0.02, b, w, h, 0.055, ry, 0.012, { tint: q.t(k, 0.86), chip: 0.3 }, 0, ln); q.geo('trim', G_CYL(), [a, h, b + ln * h], [w, 0.108, w], [PI / 2, 0, 0], { tint: q.t(k, 0.86) }); const y = (h + w) * 0.45, m = b + ln * y * 0.5, t = h + w * 0.9, e = b + ln * (y + t) * 0.5; q.hits([[a - w + 0.01, 0, m - 0.055, a + w - 0.01, y, m + 0.055], [a - w * 0.88, y, e - 0.06, a + w * 0.88, t, e + 0.06]]); };
      slab(-0.36, 0.8, 0, -0.17, 0.72, 0.27, 50); slab(0.42, 0.78, 0.05, -0.15, 0.62, 0.3, 51); slab(0.1, -0.8, 0, 0.18, 0.78, 0.29, 52);
      litter(q, -1.2, 1.2, 0.95, 1.05, 3);
    },
  });

  // ---------------- the dead village: fieldstone laid dry, a house's wall of posts and daub, its chimney, cordwood
  field('hamlet', {
    st: { mk: 'cobble', tr: 'block', ch: 0.27, L: [0.28, 0.62], v: 1.0, n: 0.02, arr: 0.035, prud: 0.035, c: [1.25, 1.2, 1.1], uv: 1.1 },
    // (a chimney with its hearth, the house gone from round it)
    // (the one in the middle has a hearth on either side)
    P(q, mid) {
      const s = Object.assign({}, this.st), hw = 0.9; coursed(q, -hw, hw, mid ? -0.3 : -0.85, 0.3, [[-hw, hw, 1.62]], s);
      for (const t of mid ? [0, 2] : [0]) { const h = q.sub(0, 0, t, 60 + t); coursed(h, -hw, hw, 0.3, 0.85, [[-hw, hw, 1.62]], Object.assign({}, s, { holes: [[-0.48, 0.48, 0, 0.81]] })); h.box('dark', -0.5, 0, 0.27, 0.5, 0.83, 0.31, 0, { n: 0, chip: 0 }); h.box('woodDark', -0.74, 0.81, 0.72, 0.74, 1.03, 0.94, 0.02, { tint: [1.0, 0.85, 0.7], uv: 1 }); h.hit(-0.74, 0.81, 0.8, 0.74, 1.03, 0.93, 'wood'); }
      q.hexa('cobble', [[-hw, 1.62, -0.85], [hw, 1.62, -0.85], [-0.56, 2.08, -0.52], [0.56, 2.08, -0.52], [-hw, 1.62, 0.85], [hw, 1.62, 0.85], [-0.56, 2.08, 0.52], [0.56, 2.08, 0.52]], 0.03, { tint: q.t(70, 1.1), n: 0.02, uv: 1.1 }); q.hits([[-0.75, 1.61, -0.72, 0.75, 1.84, 0.72], [-0.62, 1.84, -0.6, 0.62, 2.05, 0.6]]);
      for (let k = 0; k < 7; k++) { const y = 2.08 + k * 0.26, w = 0.54, l = k === 6; for (const sa of [-1, 1]) { if (l && sa > 0) continue; const m = (k % 2 ? 0.14 : -0.12); q.box('cobble', sa < 0 ? -w : m + 0.005, y + 0.004, -0.49, sa < 0 ? m - 0.005 : w, y + 0.256 - (l ? 0.06 : 0), 0.49, 0.035, { tint: q.t(80 + k * 2 + sa, 1.1), n: 0.018, chip: 0.4, uv: 1.1 }); } }
      q.hits([[-0.52, 2.05, -0.46, 0.52, 3.62, 0.46], [-0.52, 3.62, -0.46, -0.15, 3.83, 0.46]]); litter(q, -0.7, 0.9, 0.95, 1.2, 5, { mk: 'cobble', c: [1.2, 1.15, 1.05] });
    },
    // (a stone footing, posts, a plate; three bays of daub: one fallen to its laths)
    W(q) {
      const c = [0.98, 0.86, 0.72], base = coursed(q, -2.25, 2.25, -0.36, 0.36, [[-2.25, 2.25, 0.81]], this.st)(0), P = [-2.12, -0.72, 0.72, 2.12];
      P.forEach((a, i) => { q.beam('wood', [a, base - 0.02, 0], [a + (q.h(i + 5) - 0.5) * 0.04, 2.74, 0], 0.24, 0.22, { tint: q.t(10 + i, 0.8, c) }); q.hit(a - 0.115, base, -0.13, a + 0.115, 2.74, 0.13, 'wood'); });
      q.beam('wood', [-2.25, 2.84, 0], [2.02 + 0.2 * q.h(9), 2.84, 0], 0.26, 0.22, { tint: q.t(15, 0.8, c), brk: 0.3 }); q.hit(-2.24, 2.74, -0.14, 1.94 + 0.2 * q.h(9), 2.94, 0.14, 'wood');
      for (let i = 0; i < 3; i++) {
        const a0 = P[i] + 0.12, a1 = P[i + 1] - 0.12, gone = i === (q.h(20) < 0.5 ? 0 : 2);
        const h = gone ? 1.62 : 2.72, n = 4; for (let j = 0; j < n; j++) { const u0 = lerp(a0, a1, j / n), u1 = lerp(a0, a1, (j + 1) / n), t = gone ? h + 0.22 * (q.h(30 + j) - 0.5) : h, tt = gone ? h + 0.22 * (q.h(31 + j) - 0.5) : h; q.hexa('wall', [[u0, base, -0.085], [u1, base, -0.085], [u0, t, -0.075], [u1, tt, -0.075], [u0, base, 0.085], [u1, base, 0.085], [u0, t, 0.075], [u1, tt, 0.075]], 0, { tint: q.t(40 + i, 1.28, [1.08, 1.02, 0.9]), n: 0.004, uv: 2.4, chip: 0 }); }
        q.hit(a0, base, -0.105, a1, gone ? h - 0.02 : 2.74, 0.105); if (gone) for (let j = 0; j < 6; j++) { const a = lerp(a0, a1, (j + 0.5) / 6); if (q.h(50 + j) < 0.2) continue; q.rod('woodDark', [a, h - 0.15, 0], [a + 0.03, 2.75, 0], 0.014, { tint: c }); }
        if (!gone) for (const f of [-1, 1]) q.beam('wood', f > 0 ? [a0, base + 0.05, f * 0.1] : [a1, base + 0.05, f * 0.1], f > 0 ? [a1, 2.68, f * 0.1] : [a0, 2.68, f * 0.1], 0.05, 0.16, { tint: q.t(60 + i, 0.78, c) });
      }
      for (const f of [-1, 1]) q.beam('wood', [-2.2, base + 0.03, f * 0.12], [2.2, base + 0.03, f * 0.12], 0.1, 0.16, { tint: q.t(65, 0.76, c) }); litter(q, -2, 2, 0.5, 0.95, 6, { mk: 'cobble', c: this.st.c });
    },
    // (a field wall come down at a gate: its post, a rail still held)
    B(q) { this.run(q, -2.6, 2.6, -0.42, 0.42, fall(q, -2.6, 2.6, 2.2), { spare: 3 }); q.hit(2.37, 0, 0.44, 2.55, 1.5, 0.62, 'wood', 1); for (const [a, y, b] of [[2.06, 0.82, 0.45], [1.44, 0.61, 0.47]]) q.hit(a - 0.31, y - 0.09, b - 0.03, a + 0.31, y + 0.09, b + 0.03, 'wood', 1); litter(q, 0.3, 2.9, -0.95, 0.95, 18, { mk: 'cobble', s: 1.35, c: this.st.c }); q.beam('wood', [2.42, 0, 0.56], [2.5, 1.5, 0.5], 0.18, 0.18, { tint: [0.8, 0.7, 0.58] }); q.beam('wood', [2.45, 0.95, 0.42], [1.1, 0.5, 0.5], 0.05, 0.12, { tint: [0.76, 0.66, 0.54], brk: 0.25 }); },
    // (the same, low, under flat stones; a cart's wheel leant on it)
    L(q) { this.low(q, -1.75, 1.75, -0.44, 0.44); const a = q.h(5) < 0.5 ? -0.7 : 0.75; wheel(q, a, 0.52, 0.6, 0.5, -0.12); litter(q, -1.6, 1.6, 0.6, 0.95, 4, { mk: 'cobble', c: this.st.c }); },
    // (cordwood stacked between stakes)
    U(q) {
      const R = 0.155; let k = 0; for (let j = 0; j < 4; j++) { const n = j % 2 ? 5 : 6; for (let i = 0; i < n; i++, k++) { const b = (i - (n - 1) / 2) * 0.285, l = 1.0 + (q.h(k) - 0.5) * 0.1, r = R * (0.88 + 0.16 * q.h(k + 40)); q.rod('wood', [-l, 0.16 + j * 0.272, b], [l, 0.16 + j * 0.272 + (q.h(k + 70) - 0.5) * 0.02, b], r, { g: G_CYL(), one: false, tint: q.t(k + 80, 0.72, [1, 0.86, 0.72]) }); for (const e of [-1, 1]) q.geo('wood', G_CYL(), [e * (l + 0.002), 0.16 + j * 0.272, b], [r * 0.86, 0.012, r * 0.86], [0, 0, PI / 2], { tint: q.t(k + 120, 1.25, [1.05, 0.92, 0.72]), one: true }); } }
      q.box('wood', -1.06, 1.14, -0.82, 1.06, LOW - 0.03, 0.8, 0.015, { tint: q.t(200, 0.8, [1, 0.88, 0.75]) }); q.box('wood', -1.0, LOW - 0.03, -0.3, 1.1, LOW, 0.3, 0.01, { tint: q.t(201, 0.9, [1, 0.88, 0.75]) });
      for (const a of [-0.82, 0.82]) for (const f of [-1, 1]) q.rod('woodDark', [a, 0, f * 0.84], [a, 1.42, f * 0.88], 0.045, { tint: [1, 0.85, 0.7] }); q.hits([[-1.01, 0, -0.83, 1.01, 0.28, 0.83], [-1.01, 0.28, -0.71, 1.01, 0.58, 0.71], [-1.02, 0.58, -0.84, 1.02, 0.83, 0.84], [-1.02, 0.83, -0.69, 1.02, 1.17, 0.69], [-1.08, 1.17, -0.8, 1.08, 1.22, 0.8]], 'wood');
    },
  });
  // a cart's wheel leaning (ln: how far its foot stands out for each metre)
  function wheel(q, a, y, b, R, ln, o) {
    const rot = [ln, 0, 0], c = (o && o.tint) || [0.85, 0.72, 0.58], at = (u, v) => [a + u, y + v * Math.cos(ln), b + v * Math.sin(ln)];
    q.geo('wood', G_TOR(), [a, y, b], [R * 0.93, R * 0.93, R * 0.75], rot, { tint: c }); q.geo('iron', G_TOR(), [a, y, b], [R, R, R * 0.6], rot, { tint: [0.5, 0.42, 0.36] }); q.geo('wood', G_CYL(), [a, y, b], [0.09, 0.2, 0.09], [PI / 2 + ln, 0, 0], { tint: c });
    for (let i = 0; i < 9; i++) { if (q.h(i + 600) < 0.12) continue; const t = i / 9 * 2 * PI + 0.2; q.rod('wood', at(Math.cos(t) * 0.07, Math.sin(t) * 0.07), at(Math.cos(t) * R * 0.92, Math.sin(t) * R * 0.92), 0.024, { tint: c }); }
  }

  // ---------------- the city at dusk: dressed stone, columns, a palace wall with its window, balustrades
  field('dusk', {
    st: { mk: 'block', tr: 'trim', ch: 0.42, L: [0.75, 1.35], v: 0.94 },
    P(q) { column(q, { r: 0.6, h: 3.3 + 0.4 * q.h(2), mk: 'trim', v: 0.92 }); litter(q, -1.1, 1.1, -1.1, 1.1, 6, { mk: 'trim' }); },
    W(q) {
      const top = this.run(q, -2.2, 2.2, -0.36, 0.36, [[-2.2, 1.2, 2.94], [1.2, 2.2, 2.52]], { holes: [[-0.42, 0.42, 1.26, 2.1]] });
      for (const f of [-1, 1]) { const b = f * 0.4; for (const a of [-1.75, 1.0]) { q.box('trim', a - 0.24, -0.01, b - 0.08, a + 0.24, 0.3, b + 0.09, 0.02, { tint: q.t(20 + a, 0.95) }); q.box('trim', a - 0.19, 0.3, b - 0.07, a + 0.19, 2.6, b + 0.05, 0.015, { tint: q.t(22 + a, 0.92), uv: 2 }); q.box('trim', a - 0.25, 2.6, b - 0.08, a + 0.25, 2.84, b + 0.09, 0.03, { tint: q.t(24 + a, 0.97) }); } for (const s of [-1, 1]) q.box('trim', s * 0.5 - 0.09, 1.1, b - 0.06, s * 0.5 + 0.09, 2.14, b + 0.03, 0.015, { tint: q.t(30 + s, 0.95) }); q.box('trim', -0.72, 1.1, b - 0.08, 0.72, 1.25, b + 0.08, 0.02, { tint: q.t(33, 0.95) }); q.box('trim', -0.68, 2.12, b - 0.08, 0.68, 2.34, b + 0.06, 0.02, { tint: q.t(34, 0.95) }); }
      for (const a of [-1.75, 1.0]) q.hit(a - 0.2, 0, -0.46, a + 0.2, 2.84, 0.46, 'stone', 1); q.hit(-0.71, 1.1, -0.47, 0.71, 1.25, 0.47, 'stone', 1); q.hit(-0.67, 2.12, -0.455, 0.67, 2.33, 0.455, 'stone', 1); capping(q, -2.2, 1.15, top(-1), -0.36, 0.36, 0.2, { over: 0.13, L: [0.9, 1.4] }); litter(q, 0.6, 2.4, -0.95, 0.95, 7, { mk: 'trim' });
    },
    B(q) { this.run(q, -2.6, 2.6, -0.42, 0.42, fall(q, -2.6, 2.6, 2.52)); litter(q, 0.2, 2.9, -0.95, 0.95, 12, { s: 1.3 }); q.blk('trim', 1.75, -0.02, 0.78, 0.55, 0.2, 0.2, 0.25, 0.03, { tint: q.t(500, 0.97), chip: 0.6 }, 0.04, 0.1); q.box('trim', -2.66, -0.01, -0.5, -0.4, 0.22, 0.5, 0.03, { tint: q.t(501, 0.95) }); },
    low(q, a0, a1, b0, b1) { balusters(q, a0, a1, b0, b1); },
    U(q) { statueBase(q, 0.92); },
  });
  // a balustrade seen from both sides, a panel between its two rows (nothing to be seen or shot through)
  function balusters(q, a0, a1, b0, b1, o) {
    const mk = (o && o.mk) || 'trim', v = (o && o.v) || 0.94, L = a1 - a0, b = Math.min(0.3, (b1 - b0) / 2), m = (b0 + b1) / 2;
    q.box(mk, a0, -0.01, m - b - 0.04, a1, 0.2, m + b + 0.04, 0.025, { tint: q.t(700, v * 0.94) }); q.box(mk, a0 + 0.1, 0.2, m - b + 0.13, a1 - 0.1, LOW - 0.17, m + b - 0.13, 0, { tint: q.t(701, v * 0.72), n: 0.002, chip: 0, uv: 2 });
    capping(q, a0, a1, LOW - 0.17, m - b, m + b, 0.17, { mk, L: [1.0, 1.6], over: 0.04, v });
    const n = Math.max(2, Math.round((L - 0.5) / 0.3)); for (const f of [-1, 1]) for (let i = 0; i < n; i++) { if (q.h(i * 3 + f + 720) < 0.12) continue; const a = a0 + 0.25 + (L - 0.5) * (i + 0.5) / n, c = m + f * (b - 0.08), y1 = LOW - 0.17, ym = 0.2 + (y1 - 0.2) * 0.4; q.sq(mk, a, c, 0.05, 0.2, 0.085, ym, 0, { tint: q.t(730 + i, v), chip: 0 }); q.sq(mk, a, c, 0.085, ym, 0.045, y1, 0, { tint: q.t(730 + i, v), chip: 0 }); }
    for (const a of [a0 + 0.13, a1 - 0.13]) q.box(mk, a - 0.14, 0.19, m - b - 0.01, a + 0.14, LOW - 0.16, m + b + 0.01, 0.015, { tint: q.t(760 + a, v) });
    q.hit(a0 + 0.01, 0, m - b - 0.02, a1 - 0.01, 0.19, m + b + 0.02); q.hit(a0 + 0.01, 0.19, m - b + 0.03, a1 - 0.01, LOW - 0.15, m + b - 0.03);
  }
  // a statue's base, of the statue itself only its feet left
  function statueBase(q, w, o) {
    const mk = (o && o.mk) || 'trim', v = (o && o.v) || 0.94, h = [0.22, 0.4, 1.0, LOW]; q.sq(mk, 0, 0, w, -0.01, w, h[0], 0.03, { tint: q.t(1, v), chip: 0.35 }); q.sq(mk, 0, 0, w - 0.1, h[0], w - 0.18, h[1], 0.012, { tint: q.t(2, v), chip: 0.1 }); q.sq('block', 0, 0, w - 0.2, h[1], w - 0.2, h[2], 0.02, { tint: q.t(3, v), uv: 1.8 }); q.sq(mk, 0, 0, w - 0.2, h[2], w - 0.08, h[2] + 0.1, 0.01, { tint: q.t(4, v), chip: 0 }); q.sq(mk, 0, 0, w - 0.06, h[2] + 0.1, w - 0.06, h[3], 0.025, { tint: q.t(5, v), chip: 0.4 });
    for (const [sa, sb] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = w - 0.19; q.box(mk, sa * c - (sa ? 0.02 : 0.42), 0.5, sb * c - (sb ? 0.02 : 0.42), sa * c + (sa ? 0.02 : 0.42), 0.9, sb * c + (sb ? 0.02 : 0.42), 0.008, { tint: q.t(10 + sa + sb * 3, v * 0.84), chip: 0.1 }); }
    const bx = (e, ya, yb) => q.hit(-w + e, ya, -w + e, w - e, yb, w - e); bx(0.022, 0, 0.2); bx(0.185, 0.2, 1.07); bx(0.085, 1.07, LOW - 0.02);
    q.hits([[-0.27, 1.22, -0.12, 0.27, 1.37, 0.26], [0.08, 1.37, -0.13, 0.23, 1.65, 0.05], [-0.25, 1.37, -0.14, -0.07, 1.46, 0.01]]);
    for (const s of [-1, 1]) { q.geo(mk, G_RB(), [s * 0.17, LOW + 0.07, 0.08], [0.17, 0.15, 0.42], [0, s * 0.15, 0], { tint: q.t(20 + s, v) }); q.geo(mk, G_CUT(s > 0 ? 1 : 0), [s * 0.17, LOW + 0.2 + 0.05 * s, -0.04], [0.09, 0.3 + 0.1 * s, 0.1], null, { tint: q.t(22 + s, v) }); } litter(q, -1.15, 1.15, -1.0, 1.0, 5, { mk });
  }

  // ---------------- the castle's gate and the old castle: great blocks, a loophole, merlons, a parapet's stones
  // a curtain wall: its foot battered, a loophole in the middle (seen and shot through), merlons on it
  function curtain(q, st, o) {
    const H = 2.52, top = coursed(q, -2.2, 2.2, -0.44, 0.44, [[-2.2, 2.2, H]], Object.assign({}, st, { ch: 0.42, holes: [[-0.09, 0.09, 1.26, 2.1]] }));
    for (const f of [-1, 1]) { q.hexa(st.mk, [[-2.24, -0.01, f * 0.4], [2.24, -0.01, f * 0.4], [-2.2, 0.46, f * 0.4], [2.2, 0.46, f * 0.4], [-2.24, -0.01, f * 0.6], [2.24, -0.01, f * 0.6], [-2.2, 0.46, f * 0.45], [2.2, 0.46, f * 0.45]], 0.015, { tint: q.t(600 + f, 0.9), uv: 1.8 }); q.box(st.tr, -0.36, 1.0, f * 0.45 - 0.03, -0.1, 2.24, f * 0.45 + 0.03, 0.012, { tint: q.t(610, 0.98) }); q.box(st.tr, 0.1, 1.0, f * 0.45 - 0.03, 0.36, 2.24, f * 0.45 + 0.03, 0.012, { tint: q.t(611, 0.98) }); }
    q.hit(-2.22, 0, -0.565, 2.22, 0.2, 0.565); q.hit(-2.2, 0.2, -0.5, 2.2, 0.42, 0.5);
    for (const [a0, a1, h] of [[-2.2, -1.25, 0.62], [-0.55, 0.55, 0.62], [1.25, 2.2, o && o.lost ? 0.2 : 0.62]]) { const y = top(-1); q.box(st.mk, a0, y, -0.44, a1, y + h - 0.1, 0.44, 0.03, { tint: q.t(620 + a0, 0.94), n: 0.014, chip: 0.4 }); if (h > 0.3) q.hexa(st.tr, [[a0 - 0.04, y + h - 0.1, -0.5], [a1 + 0.04, y + h - 0.1, -0.5], [a0, y + h + 0.06, -0.12], [a1, y + h + 0.06, -0.12], [a0 - 0.04, y + h - 0.1, 0.5], [a1 + 0.04, y + h - 0.1, 0.5], [a0, y + h + 0.06, 0.12], [a1, y + h + 0.06, 0.12]], 0.015, { tint: q.t(630 + a0, 0.98) }); q.hit(a0, y, -0.45, a1, y + h - (h > 0.3 ? 0 : 0.1), 0.45); }
    return top;
  }
  const ring = (q, a, y, b, f) => { q.geo('iron', G_CYL(), [a, y, b], [0.07, 0.05, 0.07], [PI / 2, 0, 0], { tint: [0.6, 0.5, 0.44] }); q.geo('iron', G_LINK(), [a, y - 0.12, b + f * 0.05], [0.12, 0.12, 0.09], [0.12 * f, 0, 0], { tint: [0.6, 0.5, 0.44] }); };
  field('gate', {
    st: { mk: 'block', tr: 'trim', ch: 0.42, L: [0.7, 1.3], v: 0.92, arr: 0.028 },
    P(q, mid) { pier(q, { s: 1.36, h: 3.5 + 0.35 * q.h(3), mk: 'block', ch: 0.52 }); for (const f of [-1, 1]) ring(q, 0, 1.75, f * 0.7, f); if (!mid) litter(q, -1.1, 1.1, -1.15, 1.15, 6); },
    W(q) { curtain(q, this.st, { lost: q.h(4) < 0.5 }); litter(q, 1.0, 2.6, -1.0, 1.0, 6); },
    // (a piece of the portcullis has come down with it)
    B(q) {
      this.run(q, -2.6, 2.6, -0.44, 0.44, fall(q, -2.6, 2.6, 2.52)); litter(q, 0.2, 2.9, -0.95, 0.95, 12, { s: 1.4 });
      const c = [0.55, 0.44, 0.36], ln = -0.24, at = (u, v) => [-1.5 + u, v * Math.cos(ln) - 0.06, 0.9 + v * Math.sin(ln)]; for (let i = 0; i < 6; i++) { const u = i * 0.3 - 0.75, l = 1.45 + 0.35 * q.h(i + 520); q.rod('iron', at(u, 0), at(u, l), 0.028, { tint: c }); q.geo('iron', G_CONE(), at(u, l + 0.06), [0.04, 0.13, 0.04], [ln, 0, 0], { tint: c, one: true }); } for (const v of [0.35, 0.85, 1.35]) q.rod('iron', at(-0.86, v), at(0.86, v), 0.024, { tint: c });
    },
    U(q) { shotPile(q, 'trim'); },
  });
  // stone shot for an engine, in its timber crib
  function shotPile(q, mk) {
    const R = 0.255, c = [1, 0.96, 0.9]; let k = 10; q.box('dark', -0.96, 0, -0.7, 0.96, 0.9, 0.7, 0, { n: 0, chip: 0 });
    for (let j = 0; j < 3; j++) { const na = j === 1 ? 3 : 4, nb = j === 1 ? 2 : 3; for (let i = 0; i < na; i++) for (let m = 0; m < nb; m++, k++) { if (j === 1 && i === 1) continue; const r = R * (0.95 + 0.07 * q.h(k)); q.geo(mk, geo('ball', () => new THREE.SphereGeometry(1, 11, 8)), [(i - (na - 1) / 2) * 0.51, 0.27 + j * 0.36, (m - (nb - 1) / 2) * 0.51], [r, r, r], [q.h(k + 40) * 3, q.h(k + 80) * 6, 0], { tint: q.t(k, 0.9), uv: 0.9 }); } }
    for (const f of [-1, 1]) { for (let j = 0; j < 3; j++) { const y = 0.17 + j * 0.36; q.beam('wood', [-1.12, y, f * 0.82], [1.12, y + (q.h(k + j + f) - 0.5) * 0.03, f * 0.82], 0.07, 0.19, { tint: q.t(200 + j * 2 + f, 0.82, c) }); q.beam('wood', [f * 1.08, y + 0.01, -0.86], [f * 1.08, y + 0.01, 0.86], 0.07, 0.19, { tint: q.t(210 + j * 2 + f, 0.82, c) }); } for (const g of [-1, 1]) q.box('wood', f * 1.0 - 0.07, -0.02, g * 0.74 - 0.07, f * 1.0 + 0.07, 1.16, g * 0.74 + 0.07, 0.012, { tint: q.t(220 + f + g * 3, 0.76, c) }); }
    q.hit(-1.09, 0, -0.83, 1.09, 1.01, 0.83, 'wood'); q.hits([[-0.98, 1.01, -0.71, 0.98, 1.12, 0.71], [-0.89, 1.12, -0.63, 0.89, 1.19, 0.63]]);
  }
  field('castle', {
    st: { mk: 'block', tr: 'trim', ch: 0.36, L: [0.55, 1.05], v: 1.05 },
    P(q, mid) { pier(q, { s: 1.2, h: 3.4 + 0.3 * q.h(3), mk: 'block', v: 1.05, ch: 0.48, out: 0.02 }); for (const y of [1.15, 2.25]) for (const [sa, sb] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) q.box('iron', sa * 0.625 - (sa ? 0.018 : 0.64), y, sb * 0.625 - (sb ? 0.018 : 0.64), sa * 0.625 + (sa ? 0.018 : 0.64), y + 0.11, sb * 0.625 + (sb ? 0.018 : 0.64), 0.004, { tint: [0.55, 0.44, 0.38], chip: 0 }); if (!mid) litter(q, -1.1, 1.1, -1.1, 1.1, 5, { v: 0.95 }); },
    // (a banner's rags on it, the colours of the house)
    W(q) {
      curtain(q, this.st); const n = 6; for (const f of [-1, 1]) { const a0 = f > 0 ? 0.62 : -1.9, w = 1.25 / n; q.rod('iron', [a0 - 0.1, 2.46, f * 0.52], [a0 + 1.35, 2.46, f * 0.52], 0.022, { tint: [0.6, 0.5, 0.44] }); for (let i = 0; i < n; i++) { const l0 = 1.1 + 0.75 * q.h(i * 2 + 640 + f), l1 = 1.1 + 0.75 * q.h(i * 2 + 642 + f), u = a0 + i * w, d = (i % 2 ? 0.02 : 0) * f; const A = [u, 2.46, f * 0.51], B = [u + w, 2.46, f * 0.51], D = [u + w, 2.46 - l1, f * (0.47) + d], E = [u, 2.46 - l0, f * 0.47 + (d ? 0 : 0.02 * f)]; q.hexa('cloth', [E, D, A, B, [E[0], E[1], E[2] + f * 0.008], [D[0], D[1], D[2] + f * 0.008], [A[0], A[1], A[2] + f * 0.008], [B[0], B[1], B[2] + f * 0.008]], 0, { tint: q.t(645 + i, 1.3), n: 0, chip: 0, uv: 1.2 }); } }
    },
    B(q) { this.run(q, -2.6, 2.6, -0.44, 0.44, fall(q, -2.6, 2.6, 2.52)); litter(q, 0.1, 2.9, -0.95, 0.95, 13, { s: 1.4, v: 0.95 }); q.blk('block', 1.8, -0.02, -0.82, 0.42, 0.26, 0.24, -0.3, 0.03, { tint: q.t(505, 1.05), chip: 0.6 }, 0.1, 0.04); },
    // (an arms chest, bound with iron, on two stones)
    U(q) {
      const c = [1.0, 0.8, 0.66], I = { tint: [0.6, 0.5, 0.44], chip: 0 }; for (const a of [-0.7, 0.7]) q.box('block', a - 0.2, -0.01, -0.66, a + 0.2, 0.14, 0.66, 0.02, { tint: q.t(a + 3, 1) }); q.box('woodDark', -1.02, 0.14, -0.62, 1.02, 0.86, 0.62, 0.02, { tint: q.t(5, 1.05, c), uv: 1 });
      const P = [[-0.64, 0.86], [-0.56, 1.06], [-0.3, 1.2], [0.3, 1.2], [0.56, 1.06], [0.64, 0.86]]; for (let i = 0; i < 5; i++) { const [b0, y0] = P[i], [b1, y1] = P[i + 1]; q.hexa('woodDark', [[-1.04, 0.85, b0], [1.04, 0.85, b0], [-1.04, y0, b0], [1.04, y0, b0], [-1.04, 0.85, b1], [1.04, 0.85, b1], [-1.04, y1, b1], [1.04, y1, b1]], 0, { tint: q.t(8 + i, 1.08, c), n: 0.003, chip: 0, uv: 1 }); for (const a of [-0.78, 0, 0.78]) q.hexa('iron', [[a - 0.05, y0 - 0.01, b0], [a + 0.05, y0 - 0.01, b0], [a - 0.05, y0 + 0.02, b0], [a + 0.05, y0 + 0.02, b0], [a - 0.05, y1 - 0.01, b1], [a + 0.05, y1 - 0.01, b1], [a - 0.05, y1 + 0.02, b1], [a + 0.05, y1 + 0.02, b1]], 0, I); }
      for (const a of [-0.78, 0, 0.78]) for (const f of [-1, 1]) q.box('iron', a - 0.05, 0.14, f * 0.63 - 0.012, a + 0.05, 0.87, f * 0.63 + 0.012, 0, I); for (const f of [-1, 1]) { q.box('iron', -1.04, 0.8, f * 0.63 - 0.014, 1.04, 0.87, f * 0.63 + 0.014, 0, I); q.box('iron', -0.13, 0.6, f * 0.64 - 0.02, 0.13, 0.86, f * 0.64 + 0.02, 0.01, I); }
      q.hits([[-0.88, 0, -0.63, -0.52, 0.17, 0.63], [0.52, 0, -0.63, 0.88, 0.17, 0.63]]); q.hits([[-1.01, 0.14, -0.63, 1.01, 0.96, 0.63], [-1.03, 0.96, -0.56, 1.03, 1.1, 0.56], [-1.035, 1.1, -0.38, 1.035, 1.19, 0.38]], 'wood');
    },
  });
  // (the last field of extra: a floor hung over the abyss, what is left of a fortress on it; chains that held it)
  field('void', {
    st: { mk: 'block', tr: 'trim', ch: 0.42, L: [0.7, 1.25], v: 1.05, arr: 0.03 },
    P(q, mid) { pier(q, { s: 1.36, h: 3.5 + 0.35 * q.h(3), mk: 'block', v: 1.05, ch: 0.52 }); if (!mid) for (const f of [-1, 1]) { ring(q, 0, 2.3, f * 0.7, f); chain(q, [0, 2.16, f * 0.78], [f * 0.5, 0.04, f * 1.0], 0.12); } },
    W(q) { curtain(q, this.st, { lost: 1 }); litter(q, 1.0, 2.6, -1.0, 1.0, 7); },
    B(q) { this.run(q, -2.6, 2.6, -0.44, 0.44, fall(q, -2.6, 2.6, 2.52)); litter(q, 0.1, 2.9, -0.95, 0.95, 13, { s: 1.4 }); },
    U(q) { statueBase(q, 0.94, { v: 1.0 }); },
  });

  // ---------------- the catacombs: walls of bones between stone piers, stone coffins
  // a panel of the ends of long bones, a row of skulls (props.js, the ossuaries' own shapes)
  // (skB, skD: the same skull for the rows of them, its points drawn together where they lie close: a third of its triangles)
  const thin = (k, d) => geo('thin' + k, () => {
    const g = G.Props.PG[k], p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, C = new Map(), id = [], P = [], out = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = Math.round(x / d) + ',' + Math.round(y / d) + ',' + Math.round(z / d); let c = C.get(key); if (c === undefined) { C.set(key, (c = P.length)); P.push([0, 0, 0, 0]); } const q = P[c]; q[0] += x; q[1] += y; q[2] += z; q[3]++; id.push(c); }
    const at = (i) => { const q = P[i]; return [q[0] / q[3], q[1] / q[3], q[2] / q[3]]; };
    for (let i = 0; i + 2 < n; i += 3) { const a = id[ix ? ix.getX(i) : i], b = id[ix ? ix.getX(i + 1) : i + 1], c = id[ix ? ix.getX(i + 2) : i + 2]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
    const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((_, i) => at(i)), 3)); r.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length * 2), 2)); r.setIndex(out); r.computeVertexNormals(); return r;
  });
  const PGx = (k) => G.Props.PG && G.Props.PG[k], skB = () => PGx('skullB') && thin('skullB', 0.036), skD = () => PGx('skullD') && thin('skullD', 0.017);
  function bones(q, a0, a1, y, h, b, f, k) { const g = PGx('boneEnds'); if (!g) return; const n = Math.max(1, Math.round(h / 0.285)), d = h / n; for (let i = 0; i < n; i++) q.geo('bone', g, [(a0 + a1) / 2, y + i * d, b], [a1 - a0, d, 0.2], [0, f > 0 ? 0 : PI, 0], { tint: q.t(i * 3 + k, 0.72, [1, 0.93, 0.8]), world: false }); }
  function skulls(q, a0, a1, y, b, f, k) { const g = skB(), d = skD(); if (!g) return; const n = Math.floor((a1 - a0) / 0.27); for (let i = 0; i < n; i++) { if (q.h(i + k) < 0.1) continue; const at = [a0 + (i + 0.5) * (a1 - a0) / n, y, b], s = 1.05 + 0.15 * q.h(i + k + 30), r = [0, (f > 0 ? 0 : PI) + (q.h(i + k + 60) - 0.5) * 0.7, 0]; q.geo('bone', g, at, [s, s, s], r, { tint: q.t(i + k, 0.82, [1, 0.94, 0.82]), one: true, world: false }); q.geo('dark', d, at, [s, s, s], r, { one: true, world: false }); } }
  const loose = (q, a0, a1, b0, b1, n) => { const g = PGx('skullB'), d = PGx('skullD'); for (let i = 0; i < n; i++) { const a = lerp(a0, a1, q.h(i * 5 + 800)), b = lerp(b0, b1, q.h(i * 5 + 801)), t = q.h(i * 5 + 802) * 6; if (i % 3 === 0 && g) { q.geo('bone', g, [a, 0, b], [1, 1, 1], [0.2, t, 0], { tint: q.t(i, 0.8, [1, 0.94, 0.82]), one: true, world: false }); q.geo('dark', d, [a, 0, b], [1, 1, 1], [0.2, t, 0], { one: true, world: false }); } else { const l = 0.18 + 0.08 * q.h(i * 5 + 803), c = Math.cos(t) * l, e = Math.sin(t) * l; q.rod('bone', [a - c, 0.03, b - e], [a + c, 0.03, b + e], 0.018, { tint: q.t(i, 0.8, [1, 0.94, 0.82]) }); for (const s of [-1, 1]) q.geo('bone', G_SPH(), [a + c * s, 0.03, b + e * s], [0.032, 0.026, 0.032], null, { tint: q.t(i, 0.8, [1, 0.94, 0.82]), one: true }); } } };
  field('catacombs', {
    st: { mk: 'block', tr: 'trim', ch: 0.36, L: [0.5, 1.0], v: 0.94 },
    // (an eight-sided pier with a band of skulls round it)
    P(q, mid) {
      const h = 3.3 + 0.3 * q.h(3); column(q, { r: 0.6, h, mk: 'block', g: G_OCT(), ch: 0.56, v: 0.94 }); const g = skB(), d = skD();
      for (const y of [2.05]) { q.geo('trim', G_OCT(), [0, y - 0.05, 0], [0.8, 0.1, 0.8], null, { tint: q.t(y * 10 | 0, 0.98) }); if (g) for (let i = 0; i < 15; i++) { const t = i / 15 * 2 * PI + 0.1; if (q.h(i + y * 100) < 0.14) continue; const at = [Math.sin(t) * 0.68, y, Math.cos(t) * 0.68], r = [0, t, 0]; q.geo('bone', g, at, [1.1, 1.1, 1.1], r, { tint: q.t(i, 0.82, [1, 0.94, 0.82]), one: true, world: false }); q.geo('dark', d, at, [1.1, 1.1, 1.1], r, { one: true, world: false }); } }
      q.disc(0, 0, 0.775, 1.91, 2.22); if (!mid) loose(q, -1.1, 1.1, -1.1, 1.1, 5);
    },
    // (a stretch of ossuary: two shelves of bones either side, skulls along them, the piers and slabs that hold them)
    W(q) {
      const P = [-2.06, 0, 2.06]; q.box('block', -2.24, 0, -0.2, 2.24, 2.62, 0.2, 0, { tint: q.t(1, 0.55), n: 0, chip: 0 }); P.forEach((a, i) => { for (let k = 0; k < 5; k++) q.box('block', a - 0.2, 0.2 + k * 0.49, -0.5, a + 0.2, 0.685 + k * 0.49, 0.5, 0.025, { tint: q.t(i * 7 + k + 3, 0.94) }); });
      q.box('trim', -2.28, -0.01, -0.54, 2.28, 0.21, 0.54, 0.03, { tint: q.t(30, 0.95) }); q.box('trim', -2.24, 1.36, -0.5, 2.24, 1.47, 0.5, 0.015, { tint: q.t(31, 0.95) }); capping(q, -2.26, 2.26, 2.64, -0.48, 0.48, 0.22, { over: 0.06, L: [0.9, 1.5] });
      for (const f of [-1, 1]) for (let i = 0; i < 2; i++) { const a0 = P[i] + 0.2, a1 = P[i + 1] - 0.2; bones(q, a0, a1, 0.21, 1.14, f * 0.26, f, 40 + i + f * 5); bones(q, a0, a1, 1.47, 0.84, f * 0.26, f, 50 + i + f * 5); skulls(q, a0, a1, 2.32, f * 0.36, f, 90 + i * 20 + f * 100); }
      q.hits([[-2.27, 0, -0.54, 2.27, 0.2, 0.54], [-2.26, 0.2, -0.45, 2.26, 2.64, 0.45]]); loose(q, -2, 2, 0.6, 0.95, 5);
    },
    B(q) { const top = this.run(q, -2.6, 2.6, -0.44, 0.44, fall(q, -2.6, 2.6, 2.52), { spare: 2 }); litter(q, 0.4, 2.9, -0.95, 0.95, 9, { s: 1.2 }); loose(q, -0.4, 2.8, -0.95, 0.95, 11); for (const a of [0.5, 1.2]) if (Math.abs(top(a - 0.15) - top(a + 0.15)) < 0.01) { skulls(q, a - 0.15, a + 0.15, top(a) - 0.02, 0.12, 1, 300 + a); if (q.h(300 + a) >= 0.1) q.hit(a - 0.09, top(a), 0.01, a + 0.09, top(a) + 0.22, 0.24, 'stone', 1); } },
    // (a stone coffin, its lid of three stones, one pushed aside)
    L(q) {
      const v = 0.95; q.box('trim', -1.7, -0.01, -0.56, 1.7, 0.2, 0.56, 0.03, { tint: q.t(1, v) }); q.box('block', -1.5, 0.2, -0.43, 1.5, 0.94, 0.43, 0.02, { tint: q.t(2, v), uv: 2 }); for (const f of [-1, 1]) for (let i = 0; i < 3; i++) { const a = -0.95 + i * 0.95; q.box('trim', a - 0.34, 0.31, f * 0.44 - 0.02, a + 0.34, 0.84, f * 0.44 + 0.02, 0.012, { tint: q.t(5 + i + f * 3, 0.84), chip: 0.1 }); const g = PGx('skullB'), d = PGx('skullD'); if (g) { const at = [a, 0.46, f * 0.44], r = [0, f > 0 ? 0 : PI, 0]; q.geo('trim', g, at, [1.5, 1.5, 0.8], r, { tint: q.t(9 + i, 0.95), one: true }); q.geo('dark', d, at, [1.5, 1.5, 0.8], r, { one: true, world: false }); } }
      const e = [-1.66, -0.55, 0.5, 1.66]; for (let i = 0; i < 3; i++) { const off = i === 2 ? 0.1 : 0, a0 = e[i] + 0.01, a1 = e[i + 1] - 0.01 + off * 0.5; q.hexa('trim', [[a0, 0.94, -0.54 + off], [a1, 0.94, -0.54 + off], [a0, 1.05, -0.54 + off], [a1, 1.05, -0.54 + off], [a0, 0.94, 0.54 + off], [a1, 0.94, 0.54 + off], [a0, 1.05, 0.54 + off], [a1, 1.05, 0.54 + off]], 0.02, { tint: q.t(20 + i, v), chip: 0.4 }); q.hexa('trim', [[a0, 1.045, -0.5 + off], [a1, 1.045, -0.5 + off], [a0, LOW, -0.16 + off], [a1, LOW, -0.16 + off], [a0, 1.045, 0.5 + off], [a1, 1.045, 0.5 + off], [a0, LOW, 0.16 + off], [a1, LOW, 0.16 + off]], 0.012, { tint: q.t(20 + i, v), chip: 0.3 }); }
      q.hits([[-1.69, 0, -0.54, 1.69, 0.18, 0.54], [-1.47, 0.18, -0.45, 1.47, 0.95, 0.45]]); for (const c of [[-1.62, 0.95, -0.52, 0.51, 1.07, 0.52], [-1.62, 1.07, -0.39, 0.49, 1.13, 0.39], [-1.64, 1.13, -0.26, 0.49, 1.22, 0.26], [0.53, 0.95, -0.42, 1.67, 1.06, 0.64], [0.48, 1.06, -0.28, 1.68, 1.14, 0.49], [0.52, 1.14, -0.14, 1.69, 1.22, 0.37]]) q.hit(...c, 'stone', 1); loose(q, -1.5, 1.5, 0.65, 0.95, 4);
    },
    // (an altar with skulls heaped on it)
    U(q) { const v = 0.95; q.box('trim', -1.1, -0.01, -0.84, 1.1, 0.18, 0.84, 0.03, { tint: q.t(1, v) }); q.box('block', -0.92, 0.18, -0.66, 0.92, 0.92, 0.66, 0.02, { tint: q.t(2, v), uv: 2 }); q.box('trim', -1.06, 0.92, -0.8, 1.06, 1.08, 0.8, 0.03, { tint: q.t(3, v), chip: 0.4 }); for (const f of [-1, 1]) bones(q, -0.84, 0.84, 0.22, 0.66, f * 0.57, f, 30); for (const [b, y, a] of [[-0.36, 1.08, 0.84], [0.36, 1.08, 0.84], [0, 1.08, 0.8], [-0.02, 1.24, 0.55]]) skulls(q, -a, a, y, b, b < 0 ? -1 : 1, 400 + (b * 100 | 0) + (y * 10 | 0)); q.hits([[-1.08, 0, -0.85, 1.08, 0.16, 0.85], [-0.89, 0.16, -0.69, 0.89, 0.94, 0.69], [-1.03, 0.94, -0.78, 1.03, 1.06, 0.78], [-0.76, 1.06, -0.44, 0.76, 1.27, -0.27], [-0.76, 1.06, 0.27, 0.76, 1.27, 0.44], [-0.73, 1.06, -0.09, 0.73, 1.27, 0.09], [-0.5, 1.27, -0.11, 0.5, 1.44, 0.07]]); },
  });

  // ---------------- the great corridor: its warm stone over panels of dark wood
  function wainscot(q, a0, a1, b, f, h, k) { const n = Math.max(1, Math.round((a1 - a0) / 0.72)), w = (a1 - a0) / n, c = [1.25, 0.98, 0.76]; q.box('woodDark', a0, 0, b - 0.03, a1, h, b + 0.03, 0.004, { tint: q.t(k, 0.8, c), n: 0.002, chip: 0, uv: 1 }); q.box('woodDark', a0, h - 0.09, b - 0.055, a1, h, b + 0.055, 0.012, { tint: q.t(k + 1, 1.05, c), chip: 0.1 }); q.box('woodDark', a0, 0, b - 0.05, a1, 0.13, b + 0.05, 0.01, { tint: q.t(k + 2, 0.95, c), chip: 0.1 }); for (let i = 0; i <= n; i++) { const a = clamp(a0 + i * w, a0 + 0.045, a1 - 0.045); q.box('woodDark', a - 0.045, 0.13, b - 0.045, a + 0.045, h - 0.09, b + 0.045, 0.006, { tint: q.t(k + 3 + i, 1.0, c), chip: 0.05 }); if (i < n && q.h(k + i + 20) > 0.16) q.box('woodDark', a0 + i * w + 0.12, 0.2, b - 0.042, a0 + (i + 1) * w - 0.12, h - 0.16, b + 0.042, 0.018, { tint: q.t(k + 30 + i, 0.92, c), chip: 0, uv: 1 }); } }
  field('halls', {
    st: { mk: 'block', tr: 'trim', ch: 0.42, L: [0.7, 1.3], v: 0.96 },
    P(q, mid) { pier(q, { s: 1.16, h: 3.7, mk: 'block', cap: q.h(9) < 0.6 && !mid, v: 0.96 }); if (!mid) litter(q, -1.1, 1.1, -1.1, 1.1, 5); },
    W(q) { const top = this.run(q, -2.2, 2.2, -0.38, 0.38, [[-2.2, 2.2, 2.52]]); for (const f of [-1, 1]) { wainscot(q, -2.16, 2.16, f * 0.42, f, 1.1, 40 + f * 5); q.box('trim', -2.2, 1.98, f * 0.41 - 0.05, 2.2, 2.1, f * 0.41 + 0.05, 0.015, { tint: q.t(90 + f, 1) }); } capping(q, -2.2, 2.2, top(0), -0.38, 0.38, 0.3, { over: 0.15, L: [0.9, 1.5], gap: 0.1 }); q.hit(-2.2, 0, -0.46, 2.2, 1.1, 0.46, 'wood'); q.hit(-2.19, 1.98, -0.45, 2.19, 2.09, 0.45, 'stone', 1); },
    B(q) { this.run(q, -2.6, 2.6, -0.4, 0.4, fall(q, -2.6, 2.6, 2.52)); for (const f of [-1, 1]) wainscot(q, -2.58, -0.7, f * 0.43, f, 1.1, 40 + f * 5); q.hit(-2.58, 0, -0.47, -0.7, 1.1, 0.47, 'wood'); litter(q, 0, 2.9, -0.95, 0.95, 13, { s: 1.3 }); q.beam('woodDark', [0.2, 0.05, 0.75], [1.5, 0.09, 0.6], 0.2, 0.04, { tint: [1.2, 0.95, 0.75], brk: 0.3 }); },
    low(q, a0, a1, b0, b1) { coursed(q, a0, a1, b0 + 0.05, b1 - 0.05, [[a0, a1, LOW - 0.16]], Object.assign({}, this.st, { ch: (LOW - 0.16) / 3 })); capping(q, a0, a1, LOW - 0.16, b0 + 0.05, b1 - 0.05, 0.16, { over: 0.1 }); for (const f of [-1, 1]) wainscot(q, a0 + 0.02, a1 - 0.02, f > 0 ? b1 - 0.01 : b0 + 0.01, f, 0.92, 40 + f * 5); q.hit(a0, 0, b0 - 0.03, a1, 0.92, b1 + 0.03, 'wood'); },
    U(q) { statueBase(q, 0.92, { v: 1.0 }); },
  });

  // ---------------- the sunken halls: wet stone gone green, the water's mains and its sluice
  // (moss in low tufts, thick here and none there; y: what it grows on)
  const moss = (q, a0, a1, y, b0, b1, k) => { const n = Math.ceil((a1 - a0) / 0.085); for (let i = 0; i < n; i++) { const a = lerp(a0, a1, (i + q.h(k + i * 3)) / n), pt = 0.5 + 0.5 * Math.sin(a * 2.3 + k) + 0.35 * Math.sin(a * 5.1 + k * 2); if (q.h(k + i * 3 + 1) > pt * 0.8) continue; const s = 0.045 + 0.06 * q.h(k + i * 3 + 2), b = lerp(b0, b1, q.h(k + i * 5 + 400)); q.geo('moss', G_DODE(), [a, y - 0.005, b], [s * 1.5, s * 0.55, s * 1.2], [q.h(k + i) * 0.4, q.h(k + i + 80) * 6, 0], { tint: q.t(k + i, 0.36, [1.05, 1, 0.9]), uv: 0.8 }); } };
  // a cast main lying along a on its saddles, flanged
  function main(q, a0, a1, b, R, y, o) { const c = (o && o.c) || [0.78, 0.56, 0.42], mk = (o && o.mk) || 'iron'; q.rod(mk, [a0, y, b], [a1, y, b], R, { g: G_DRUM(), one: false, tint: q.t(o && o.k || 1, 0.95, c), uv: 1.5 }); for (const a of (o && o.fl) || [a0 + 0.06, (a0 + a1) / 2, a1 - 0.06]) { q.rod(mk, [a - 0.05, y, b], [a + 0.05, y, b], R + 0.075, { g: G_DRUM(), one: false, tint: q.t(7 + (a * 10 | 0), 0.85, c) }); for (let i = 0; i < 10; i++) { const t = i / 10 * 2 * PI; q.rod(mk, [a - 0.075, y + Math.sin(t) * (R + 0.04), b + Math.cos(t) * (R + 0.04)], [a + 0.075, y + Math.sin(t) * (R + 0.04), b + Math.cos(t) * (R + 0.04)], 0.018, { tint: c }); } } for (const [a, f] of [[a0, -1], [a1, 1]]) q.rod('dark', [a, y, b], [a + f * 0.006, y, b], R * 0.86, { g: G_DRUM() }); }
  field('flooded', {
    st: { mk: 'block', tr: 'trim', ch: 0.36, L: [0.6, 1.15], v: 0.98 },
    P(q, mid) { pier(q, { s: 1.22, h: 3.4 + 0.3 * q.h(3), mk: 'block', v: 0.98, ch: 0.5, out: 0.02 }); for (const y of [0.95, 2.5]) for (const [sa, sb] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) q.box('iron', sa * 0.63 - (sa ? 0.016 : 0.645), y, sb * 0.63 - (sb ? 0.016 : 0.645), sa * 0.63 + (sa ? 0.016 : 0.645), y + 0.12, sb * 0.63 + (sb ? 0.016 : 0.645), 0.004, { tint: [0.62, 0.42, 0.3], chip: 0 }); for (const f of [-1, 1]) { moss(q, -0.74, 0.74, 0.4, f * 0.66 - 0.06, f * 0.66 + 0.06, 90 + f); moss(q, -0.85, 0.85, 0.01, f * 0.8 - 0.05, f * 0.8 + 0.08, 95 + f); } if (!mid) litter(q, -1.1, 1.1, -1.1, 1.1, 4); },
    // (a wall a water main went through, its cut ends)
    W(q) { const top = this.run(q, -2.2, 2.2, -0.4, 0.4, [[-2.2, 1.35, H3], [1.35, 2.2, 2.52]]); for (const a of [-1.15, 0.75]) { const R = 0.27, y = a < 0 ? 1.72 : 1.1; q.hit(a - 0.29, y - 0.29, -0.585, a + 0.29, y + 0.29, 0.585, 'metal', 1); q.rod('iron', [a, y, -0.58], [a, y, 0.58], R, { g: G_DRUM(), one: false, tint: [0.72, 0.5, 0.38] }); for (const f of [-1, 1]) { q.rod('iron', [a, y, f * 0.49], [a, y, f * 0.59], R + 0.07, { g: G_DRUM(), one: false, tint: [0.66, 0.46, 0.35] }); q.rod('dark', [a, y, f * 0.59], [a, y, f * 0.596], R * 0.82, { g: G_DRUM() }); q.box('trim', a - 0.44, y - 0.44, f * 0.4 - 0.03, a + 0.44, y - 0.33, f * 0.4 + 0.03, 0.01, { tint: q.t(30, 0.9) }); for (let i = 0; i < 3; i++) { const l = (y - 0.46) * (0.5 + 0.5 * q.h(i + 60 + f)), u = a - 0.16 + i * 0.15; q.hexa('block', [[u - 0.02, y - 0.45 - l, f * 0.41 - 0.012], [u + 0.03, y - 0.45 - l, f * 0.41 - 0.012], [u - 0.06, y - 0.44, f * 0.41 - 0.012], [u + 0.06, y - 0.44, f * 0.41 - 0.012], [u - 0.02, y - 0.45 - l, f * 0.41 + 0.012], [u + 0.03, y - 0.45 - l, f * 0.41 + 0.012], [u - 0.06, y - 0.44, f * 0.41 + 0.012], [u + 0.06, y - 0.44, f * 0.41 + 0.012]], 0, { tint: [0.5, 0.42, 0.33], chip: 0, n: 0 }); } moss(q, a - 0.42, a + 0.42, y - 0.33, f * 0.4 - 0.03, f * 0.4 + 0.05, 31 + f); } } moss(q, -2.2, 1.3, top(0), -0.4, 0.4, 500); moss(q, -2.1, 2.1, 0.03, 0.38, 0.62, 540); moss(q, -2.1, 2.1, 0.03, -0.62, -0.38, 560); },
    B(q) { const S = fall(q, -2.6, 2.6, 2.52), top = this.run(q, -2.6, 2.6, -0.44, 0.44, S); S.forEach((s, i) => moss(q, s[0], s[1], top((s[0] + s[1]) / 2), -0.44, 0.44, 500 + i * 13)); litter(q, 0.1, 2.9, -0.95, 0.95, 12, { s: 1.3 }); moss(q, -2.4, 2.4, 0.03, 0.42, 0.75, 580); },
    L(q) { q.box('block', -1.6, -0.01, -0.4, 1.6, 0.34, 0.4, 0.03, { tint: q.t(1, 0.95), uv: 1.8 }); main(q, -1.75, 1.75, 0, 0.47, 0.72, { k: 3 }); for (const a of [-0.95, 0.95]) q.box('block', a - 0.2, 0.3, -0.55, a + 0.2, 0.62, 0.55, 0.03, { tint: q.t(5 + a, 0.98) }); q.hit(-1.57, 0, -0.39, 1.57, 0.34, 0.39); for (const a of [-0.945, 0.945]) q.hit(a - 0.175, 0.3, -0.54, a + 0.175, 0.58, 0.54, 'stone', 1); q.hits([[-1.78, 0.21, -0.18, 1.78, 1.2, 0.18], [-1.77, 0.27, -0.36, 1.77, 1.09, 0.36], [-1.77, 0.51, -0.47, 1.77, 0.94, 0.47]], 'metal'); moss(q, -1.5, 1.5, 0.05, 0.38, 0.6, 600); moss(q, -1.5, 1.5, 0.05, -0.6, -0.38, 620); },
    low(q, a0, a1, b0, b1) { BASE.low.call(this, q, a0, a1, b0, b1); moss(q, a0, a1, LOW - 0.01, b0, b1, 640); },
    // (a sluice's seat: its spindle and hand wheel, the gate rusted shut)
    U(q) { const c = [0.72, 0.5, 0.38]; q.box('block', -1.05, -0.01, -0.62, 1.05, 0.5, 0.62, 0.03, { tint: q.t(1, 0.98), uv: 1.8 }); for (const f of [-1, 1]) q.box('block', f * 0.82 - 0.22, 0.5, -0.5, f * 0.82 + 0.22, 1.08, 0.5, 0.03, { tint: q.t(3 + f, 0.98) }); q.box('iron', -0.62, 0.5, -0.12, 0.62, 1.02, 0.12, 0.01, { tint: c, chip: 0 }); for (const a of [-0.4, 0, 0.4]) for (const f of [-1, 1]) q.box('iron', a - 0.04, 0.5, f * 0.15 - 0.04, a + 0.04, 1.0, f * 0.15 + 0.04, 0.005, { tint: [0.6, 0.42, 0.32], chip: 0 }); q.box('trim', -1.06, 1.06, -0.36, 1.06, LOW, 0.36, 0.03, { tint: q.t(9, 0.98), chip: 0.4 }); q.rod('iron', [0, LOW, 0], [0, LOW + 0.26, 0], 0.045, { tint: c }); q.geo('iron', G_TOR(), [0, LOW + 0.22, 0], [0.3, 0.3, 0.3], [PI / 2, 0, 0], { tint: c }); for (let i = 0; i < 5; i++) { const t = i / 5 * 2 * PI; q.rod('iron', [0, LOW + 0.22, 0], [Math.cos(t) * 0.29, LOW + 0.22, Math.sin(t) * 0.29], 0.015, { tint: c }); } q.hits([[-1.03, 0, -0.6, 1.03, 0.48, 0.6], [-1.02, 0.48, -0.48, -0.62, 1.06, 0.48], [0.62, 0.48, -0.48, 1.02, 1.06, 0.48], [-1.03, 1.06, -0.34, 1.03, 1.22, 0.34]]); q.hits([[-0.8, 0.48, -0.11, 0.8, 1.08, 0.11]], 'metal'); moss(q, -1, 1, 0.5, 0.2, 0.6, 660); moss(q, -1, 1, 0.03, 0.55, 0.8, 670); },
  });

  // ---------------- the frozen hall: stone in a skin of ice, blocks cut from the lake
  const rime = { mk: 'trim', c: [1.5, 1.58, 1.68] };
  const icicles = (q, a0, a1, y, b, k, l) => { const n = Math.floor((a1 - a0) / 0.13); for (let i = 0; i < n; i++) { if (q.h(k + i) < 0.4) continue; const h = (l || 0.5) * (0.2 + 0.8 * q.h(k + i + 50) * q.h(k + i + 90)); q.geo('ice', G_CONE(), [lerp(a0, a1, (i + q.h(k + i + 20)) / n), y - h / 2, b + (q.h(k + i + 70) - 0.5) * 0.03], [0.018 + h * 0.055, h, 0.018 + h * 0.055], [PI, 0, 0], { tint: [0.95, 0.99, 1], one: true }); } };
  // (snow drifted on a top: low humps of it)
  const drift = (q, a0, a1, y, b0, b1, k) => { const n = Math.max(2, Math.ceil((a1 - a0) / 0.24)), w = (a1 - a0) / n; for (let i = 0; i < n; i++) { const e = i === 0 || i === n - 1, m = e ? 0.6 : 1; q.geo(rime.mk, G_SPH(), [a0 + (i + 0.5) * w, y - 0.025, (b0 + b1) / 2 + (q.h(k + i) - 0.5) * 0.05], [w * (e ? 0.7 : 1.5), (0.075 + 0.045 * (0.5 + 0.5 * Math.sin(i * 0.8 + k)) + 0.015 * q.h(k + i + 9)) * m, (b1 - b0) * (0.47 + 0.05 * q.h(k + i + 5)) * (e ? 0.85 : 1)], null, { tint: [0.98 * rime.c[0], 0.98 * rime.c[1], 0.98 * rime.c[2]], uv: 2 }); } };
  // (water that ran down a face and froze: rounded runs close together, wider at the foot, their heads thinning out into the stone)
  const flow = (q, a0, a1, b, f, h, k, turn) => { const n = Math.max(2, Math.round((a1 - a0) / 0.15)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = lerp(a0, a1, t), y = h * (0.93 + 0.07 * Math.sin(PI * t)) * (0.95 + 0.05 * q.h(k + i)), r = 0.1 + 0.035 * q.h(k + i + 20), at = (v, u) => (turn ? [b + f * 0.01, v, u] : [u, v, b + f * 0.01]); const sz = (x, v) => (turn ? [x * 0.75, v, x] : [x, v, x * 0.75]); q.geo('ice', geo('run', () => { const g = new THREE.CylinderGeometry(0.12, 1.5, 1, 9, 6), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const v = p.getY(j) + 0.5, l = Math.hypot(p.getX(j), p.getZ(j)) || 1, R = (v > 0.98 ? 0.32 : v > 0.8 ? 0.72 : 0.72 + 0.65 * Math.pow(1 - v, 2.4) + 0.1 * Math.sin(v * 17)) * (l < 0.05 ? 0 : 1); p.setX(j, p.getX(j) / l * R); p.setZ(j, p.getZ(j) / l * R); } g.computeVertexNormals(); return g; }), at(y / 2, a), sz(r * 1.25, y), [0, q.h(k + i + 40) * 6, 0], { tint: q.t(k + i, 0.98, [0.93, 0.98, 1.03]), uv: 1.4 }); } };
  const iceBlk = (q, a0, y0, b0, a1, y1, b1, k) => q.box('ice', a0, y0, b0, a1, y1, b1, 0.045, { tint: q.t(k, 0.98, [0.93, 0.98, 1.03]), n: 0.02, chip: 0.5, chipS: 0.1, uv: 1.6 });
  field('frozen', {
    st: { mk: 'block', tr: 'trim', ch: 0.36, L: [0.55, 1.1], v: 0.95 }, more: 1,
    // (a pier the water ran down and froze on)
    P(q, mid) {
      const h = 3.4 + 0.3 * q.h(3), Q = pier(q, { s: 1.12, h, mk: 'block', ch: 0.5, v: 0.95 });
      for (const f of [-1, 1]) { flow(q, -0.56, 0.1 + 0.46 * q.h(90 + f), f * 0.57, f, h - 0.75, 100 + f * 7); flow(q, -0.1 - 0.46 * q.h(94 + f), 0.56, f * 0.57, f, h - 0.75, 140 + f * 7, 1); }
      for (let i = 0; i < 9; i++) { const t = i / 9 * 2 * PI + q.h(i + 150); q.geo('ice', G_DODE(), [Math.cos(t) * 0.72, 0.06, Math.sin(t) * 0.72], [0.26, 0.12 + 0.08 * q.h(i + 160), 0.24], [0, t, 0], { tint: [0.92, 0.97, 1], uv: 1.6 }); } { const y = (h - 0.75) * 0.88, u = 0.1 + 0.23 * (q.h(89) + q.h(91)), v = 0.1 + 0.23 * (q.h(93) + q.h(95)); q.hit(-0.64, 0.4, mid ? -0.4 : -0.64, mid ? 0.64 : u, y, mid ? 0.4 : 0.64, 'ice'); q.hit(mid ? -0.4 : -0.64, 0.4, mid ? -0.64 : -v, mid ? 0.4 : 0.64, y, 0.64, 'ice'); } Q.forEach((y, i) => drift(q, i & 1 ? 0 : -0.5, i & 1 ? 0.5 : 0, y, i & 2 ? 0 : -0.5, i & 2 ? 0.5 : 0, 140 + i * 9)); if (!mid) litter(q, -1.1, 1.1, -1.1, 1.1, 5, { mk: 'ice', v: 1 });
    },
    W(q) {
      const top = this.run(q, -2.2, 2.2, -0.4, 0.4, [[-2.2, 2.2, 2.52]])(0); capping(q, -2.2, 2.2, top, -0.4, 0.4, 0.2, { over: 0.1 }); drift(q, -2.2, 2.2, top + 0.2, -0.46, 0.46, 200); for (const f of [-1, 1]) { icicles(q, -2.15, 2.15, top + 0.01, f * 0.48, 210 + f * 40, 0.85); const c = -1.1 + 0.5 * q.h(300 + f), d = 0.75 + 0.6 * q.h(302 + f); flow(q, c - 0.75, c + 0.55, f * 0.4, f, 2.6, 310 + f * 9); flow(q, d - 0.35, d + 0.6, f * 0.4, f, 2.6, 330 + f * 9); q.hit(c - 0.75, 0, f * 0.3, c + 0.55, 2.4, f * 0.5, 'ice'); q.hit(d - 0.35, 0, f * 0.3, d + 0.6, 2.4, f * 0.5, 'ice'); }
    },
    B(q) { const S = fall(q, -2.6, 2.6, 2.52), top = this.run(q, -2.6, 2.6, -0.42, 0.42, S, { snow: 0.045 }); S.forEach((s, i) => drift(q, s[0] + 0.03, s[1] - 0.03, top((s[0] + s[1]) / 2), -0.42, 0.42, 330 + i * 9)); icicles(q, -2.5, -1.4, top(-2), 0.44, 400, 0.6); icicles(q, -2.5, -1.4, top(-2), -0.44, 440, 0.6); litter(q, 0, 2.9, -0.95, 0.95, 10, { s: 1.3 }); litter(q, -0.6, 2.8, -0.95, 0.95, 7, { mk: 'ice', s: 1.5, k: 900, v: 1 }); },
    // (blocks sawn from the ice, stood in a row, one laid over)
    low(q, a0, a1, b0, b1, most) { const BX = [], n = Math.max(1, Math.round((a1 - a0) / 0.98)), w = (a1 - a0) / n, up = Math.floor(q.h(500) * n); for (let i = 0; i < n; i++) { const a = a0 + i * w, d = (q.h(i + 505) - 0.5) * 0.08; if (i === up) { iceBlk(q, a + 0.02, 0, b0 + d, a + w - 0.02, 0.61, b1 + d, 510 + i); iceBlk(q, a + 0.05, 0.615, b0 + 0.04 - d, a + w - 0.03, LOW, b1 - 0.02 - d, 520 + i); BX.push([a + 0.02, 0, b0, a + w - 0.02, 0.61, b1], [a + 0.05, 0.61, b0, a + w - 0.03, LOW, b1]); } else BX.push([a, 0, b0, a + w, LOW - 0.05 * q.h(i + 530), b1]); if (i !== up) iceBlk(q, a + 0.015, 0, b0 + d, a + w - 0.015, LOW - 0.05 * q.h(i + 530), b1 + d, 510 + i); } drift(q, a0 + 0.05, a1 - 0.05, LOW - 0.03, b0 + 0.03, b1 - 0.03, 540); if (most) q.hit(a0 + 0.12, LOW - 0.03, b0 + 0.22, a1 - 0.12, LOW + 0.05, b1 - 0.22, 'ice'); snug(q, BX, most || 2, 'ice', null, 0.035); },
    L(q) { this.low(q, -1.75, 1.75, -0.44, 0.44, 5); litter(q, -1.7, 1.7, 0.55, 0.95, 6, { mk: 'ice', v: 1 }); },
    U(q) { crag(q, -1.08, 1.08, -0.8, 0.8, [[-1.08, 1.08, LOW + 0.06]], { mk: 'ice', c: [0.93, 0.98, 1.03], k: 300, most: 2 }); q.hit(-0.82, 1.1, -0.42, 0.82, 1.27, 0.42, 'ice'); drift(q, -0.9, 0.9, LOW - 0.04, -0.6, 0.6, 700); litter(q, -1.2, 1.2, -1.0, 1.0, 6, { mk: 'ice', v: 1 }); },
  });

  // ---------------- the foundry: firebrick strapped with iron, moulds and pigs, a ladle
  const I0 = { tint: [0.62, 0.55, 0.5], chip: 0.05, chipS: 0.03, n: 0.003 };
  field('foundry', {
    st: { mk: 'wall', tr: 'block', ch: 0.3, L: [0.5, 0.85], v: 0.95, arr: 0.014, n: 0.005, prud: 0.008, uv: 1.2 },
    // (a flue stack, strapped)
    P(q, mid) { const w = 0.72, H = 3.6, s = Object.assign({ inset: -0.01 }, this.st); q.box('block', -0.9, -0.01, -0.9, 0.9, 0.28, 0.9, 0.03, { tint: q.t(1, 0.95) }); q.hit(-0.9, 0, -0.9, 0.9, 0.28, 0.9); coursed(q, -w, w, -w, w, mid ? [[-w, w, H]] : [[-w, -0.2, H], [-0.2, w, H - 0.3 * (1 + Math.floor(q.h(2) * 2))]], s); for (const y of [0.75, 1.72, 2.7]) { for (const [sa, sb] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { q.box('iron', sa * (w + 0.025) - (sa ? 0.02 : w + 0.04), y, sb * (w + 0.025) - (sb ? 0.02 : w + 0.04), sa * (w + 0.025) + (sa ? 0.02 : w + 0.04), y + 0.14, sb * (w + 0.025) + (sb ? 0.02 : w + 0.04), 0.004, I0); for (const u of [-0.5, 0.5]) q.geo('iron', G_SPH(), [sa ? sa * (w + 0.05) : u, y + 0.07, sb ? sb * (w + 0.05) : u], [0.035, 0.035, 0.035], null, I0); } } for (const sa of [-1, 1]) for (const sb of [-1, 1]) { q.box('iron', sa * (w + 0.012) - 0.07 * (sa > 0 ? 1 : 0) - 0.012, 0.28, sb * (w + 0.018) - 0.014, sa * (w + 0.012) + 0.07 * (sa < 0 ? 1 : 0) + 0.012, 3.0, sb * (w + 0.018) + 0.014, 0, I0); } if (!mid) litter(q, -1.1, 1.1, -1.1, 1.1, 6, { mk: 'wall', v: 0.8 }); },
    // (a cold furnace's front: buckstays and tie rods, a mouth shut by its iron door)
    W(q) { const top = this.run(q, -2.2, 2.2, -0.42, 0.42, [[-2.2, 2.2, 2.7]])(0); capping(q, -2.2, 2.2, top, -0.42, 0.42, 0.18, { mk: 'block', over: 0.05 }); for (const a of [-1.75, -0.85, 0.85, 1.75]) { for (const f of [-1, 1]) { q.box('iron', a - 0.09, 0, f * 0.47 - 0.05, a + 0.09, 2.95, f * 0.47 + 0.05, 0.006, I0); q.box('iron', a - 0.025, 0, f * 0.53 - 0.03, a + 0.025, 2.95, f * 0.53 + 0.03, 0, I0); } q.rod('iron', [a, 2.98, -0.6], [a, 2.98, 0.6], 0.028, I0); for (const f of [-1, 1]) q.geo('iron', G_CYL(), [a, 2.98, f * 0.58], [0.05, 0.05, 0.05], [PI / 2, 0, 0], I0); }
      for (const f of [-1, 1]) { const b = f * 0.45; q.box('iron', -0.62, 0.5, b - 0.04, 0.62, 1.7, b + 0.04, 0.01, { tint: [0.5, 0.43, 0.38], chip: 0 }); q.box('iron', -0.48, 0.62, b + f * 0.05 - 0.02, 0.48, 1.58, b + f * 0.05 + 0.02, 0.012, { tint: [0.7, 0.55, 0.45], chip: 0 }); for (const y of [0.8, 1.4]) q.box('iron', -0.6, y - 0.04, b + f * 0.07 - 0.015, 0.36, y + 0.04, b + f * 0.07 + 0.015, 0, I0); for (let i = 0; i < 8; i++) q.geo('iron', G_SPH(), [i < 4 ? -0.55 : 0.55, 0.62 + (i % 4) * 0.32, b + f * 0.045], [0.03, 0.03, 0.03], null, I0); q.box('block', -0.8, 0.36, b - 0.09, 0.8, 0.5, b + 0.09, 0.02, { tint: q.t(9 + f, 0.9) }); q.box('block', -0.78, 1.7, b - 0.07, 0.78, 1.9, b + 0.07, 0.02, { tint: q.t(12 + f, 0.72) }); } q.hit(-0.64, 0.35, -0.51, 0.64, 1.89, 0.51, 'metal'); for (const a of [-1.73, -0.83, 0.83, 1.73]) q.hit(a - 0.085, 0, -0.545, a + 0.085, 2.96, 0.545, 'metal', 1); },
    B(q) { this.run(q, -2.6, 2.6, -0.42, 0.42, fall(q, -2.6, 2.6, 2.4), { spare: 1 }); q.hit(-2.2, 0, -0.5, -2.02, 2.42, 0.5, 'metal', 1); litter(q, 0, 2.9, -0.95, 0.95, 16, { mk: 'wall', s: 1.2, v: 0.8 }); for (const f of [-1, 1]) q.box('iron', -2.2, 0, f * 0.46 - 0.04, -2.02, 2.42, f * 0.46 + 0.04, 0.006, I0); q.beam('iron', [0.2, 0.09, -0.72], [2.5, 0.12, -0.62], 0.12, 0.12, I0); },
    // (moulding boxes stacked, their sand baked hard)
    L(q) { let k = 0; for (let i = 0; i < 4; i++) { const n = 3; for (let j = 0; j < n; j++, k++) { const a = -1.72 + i * 0.87, d = (q.h(k) - 0.5) * 0.06, y = j * 0.4, w = 0.83, b = 0.46; q.box('dark', a + 0.03, y + 0.02, -b + 0.03 + d, a + w - 0.03, y + 0.36, b - 0.03 + d, 0, { chip: 0, n: 0 }); for (const f of [-1, 1]) { q.box('iron', a, y + 0.005, f * (b - 0.03) - 0.03 + d, a + w, y + 0.39, f * (b - 0.03) + 0.03 + d, 0.008, { tint: q.t(k + 20, 0.62, [1, 0.86, 0.76]), chip: 0.05 }); q.box('iron', a + (f > 0 ? w - 0.05 : 0), y + 0.005, -b + d, a + (f > 0 ? w : 0.05), y + 0.39, b + d, 0.008, { tint: q.t(k + 40, 0.62, [1, 0.86, 0.76]), chip: 0.05 }); q.box('iron', a - 0.01, y + 0.33, f * b - 0.03 + d, a + w + 0.01, y + 0.39, f * b + 0.03 + d, 0.004, I0); for (const u of [0.25, 0.58]) q.box('iron', a + u - 0.02, y + 0.03, f * b - 0.022 + d, a + u + 0.02, y + 0.33, f * b + 0.022 + d, 0, I0); } if (j === n - 1) q.box('mud', a + 0.05, y + 0.34, -b + 0.06 + d, a + w - 0.05, y + 0.385, b - 0.06 + d, 0.01, { tint: q.t(k, 0.8), n: 0.012 }); } } q.hit(-1.72, 0, -0.46, 1.72, 1.19, 0.46, 'metal'); },
    low(q, a0, a1, b0, b1) { coursed(q, a0, a1, b0, b1, [[a0, a1, LOW - 0.14]], Object.assign({}, this.st, { ch: (LOW - 0.14) / 4 })); q.box('iron', a0 - 0.01, LOW - 0.145, b0 - 0.05, a1 + 0.01, LOW - 0.06, b1 + 0.05, 0.01, I0); for (const f of [-1, 1]) q.box('iron', a0 - 0.01, LOW - 0.24, (f > 0 ? b1 : b0) + f * 0.05 - 0.012, a1 + 0.01, LOW - 0.06, (f > 0 ? b1 : b0) + f * 0.05 + 0.012, 0, I0); q.hit(a0, LOW - 0.14, b0 - 0.04, a1, LOW - 0.01, b1 + 0.04, 'metal'); const n = Math.floor((a1 - a0) / 0.24); for (let i = 0; i < n; i++) if (q.h(i + 60) > 0.25) q.hexa('iron', [[a0 + i * 0.24 + 0.02, LOW - 0.06, b0 + 0.08], [a0 + i * 0.24 + 0.2, LOW - 0.06, b0 + 0.08], [a0 + i * 0.24 + 0.05, LOW + 0.04, b0 + 0.11], [a0 + i * 0.24 + 0.17, LOW + 0.04, b0 + 0.11], [a0 + i * 0.24 + 0.02, LOW - 0.06, b1 - 0.08], [a0 + i * 0.24 + 0.2, LOW - 0.06, b1 - 0.08], [a0 + i * 0.24 + 0.05, LOW + 0.04, b1 - 0.11], [a0 + i * 0.24 + 0.17, LOW + 0.04, b1 - 0.11]], 0.008, { tint: q.t(i + 80, 0.7, [1, 0.88, 0.8]) }); },
    // (a ladle in its cradle, a skin of slag in it)
    U(q) { for (const f of [-1, 1]) { q.box('iron', f * 0.92 - 0.12, 0, -0.62, f * 0.92 + 0.12, 0.13, 0.62, 0.01, I0); q.beam('iron', [f * 0.92, 0.1, -0.5], [f * 0.92, 0.86, 0], 0.12, 0.12, I0); q.beam('iron', [f * 0.92, 0.1, 0.5], [f * 0.92, 0.86, 0], 0.12, 0.12, I0); q.rod('iron', [f * 0.6, 0.84, 0], [f * 1.08, 0.84, 0], 0.085, { g: G_CYL(), tint: I0.tint }); } q.box('iron', -0.9, 0.0, -0.1, 0.9, 0.12, 0.1, 0.01, I0); const pr = [[0.5, 0.16], [0.6, 0.2], [0.72, 1.16], [0.8, 1.17], [0.8, 1.24], [0.68, 1.24], [0.64, 1.05]]; q.geo('iron', geo('ladle', () => { const g = new THREE.LatheGeometry([new THREE.Vector2(0.001, 0.16), ...pr.map((p) => new THREE.Vector2(p[0], p[1])), new THREE.Vector2(0.001, 1.06)], 22); return g; }), [0, 0, 0], [1, 1, 1], null, { tint: [0.6, 0.48, 0.42], uv: 1.2 }); for (const y of [0.5, 0.86]) q.geo('iron', G_DRUM(), [0, y, 0], [0.6 + (y - 0.2) * 0.125 + 0.022, 0.08, 0.6 + (y - 0.2) * 0.125 + 0.022], null, I0); q.geo('rock', G_DODE(), [0.05, 1.05, 0], [0.6, 0.09, 0.6], [0, 1, 0], { tint: [0.6, 0.55, 0.52] }); q.hits([[-0.57, 0.17, -0.31, 0.57, 0.5, 0.31], [-0.47, 0.25, -0.47, 0.47, 1.14, 0.47], [-0.3, 0.16, -0.58, 0.3, 0.5, 0.58], [-0.64, 0.5, -0.28, 0.64, 0.79, 0.28], [-0.55, 0.5, -0.41, 0.55, 0.87, 0.41], [-0.35, 0.5, -0.62, 0.35, 1.15, 0.62], [-0.67, 0.79, -0.28, 0.67, 1.14, 0.28], [-0.58, 0.79, -0.46, 0.58, 1.16, 0.46], [-0.26, 0.79, -0.67, 0.26, 1.16, 0.67]], 'metal'); for (const [u, v] of [[0.76, 0.35], [0.62, 0.56], [0.36, 0.75]]) q.hit(-u, 1.14, -v, u, 1.25, v, 'metal', 1); for (const f of [-1, 1]) for (const c of [[-0.13, 0, -0.63, 0.115, 0.15, 0.63], [-0.05, 0.15, -0.46, 0.05, 0.37, -0.32], [-0.05, 0.37, -0.32, 0.05, 0.58, -0.2], [-0.05, 0.15, 0.32, 0.05, 0.37, 0.46], [-0.05, 0.37, 0.2, 0.05, 0.58, 0.32], [-0.07, 0.5, -0.18, 0.07, 0.76, 0.18], [-0.24, 0.76, -0.08, 0.24, 0.92, 0.08]]) { const a = f * (c[4] > 0.9 ? 0.86 : 0.92); q.hit(a + c[0], c[1], c[2], a + c[3], c[4], c[5], 'metal', c[4] > 0.5 && c[4] !== 0.76); } litter(q, -1.1, 1.1, 0.7, 1.0, 4, { mk: 'wall', v: 0.8 }); },
  });

  // ---------------- the temple in the sky: white stone, drums of a fallen column
  field('sanctum', {
    st: { mk: 'wall', tr: 'block', ch: 0.42, L: [0.8, 1.4], v: 0.96, arr: 0.016, n: 0.004, chip: 0.14 },
    P(q, mid) { column(q, { r: 0.62, h: 3.4 + 0.4 * q.h(2), mk: 'block', tr: 'block', v: 0.96 }); if (!mid) litter(q, -1.1, 1.1, -1.1, 1.1, 5, { v: 0.95 }); },
    W(q) { const top = this.run(q, -2.2, 2.2, -0.36, 0.36, [[-2.2, 2.2, 2.52]])(0); for (const f of [-1, 1]) for (const a of [-1.85, 0, 1.85]) { q.box('block', a - 0.26, -0.01, f * 0.42 - 0.1, a + 0.26, 0.26, f * 0.42 + 0.1, 0.02, { tint: q.t(a * 3 + f + 9, 0.97) }); q.box('block', a - 0.2, 0.26, f * 0.4 - 0.08, a + 0.2, 2.3, f * 0.4 + 0.08, 0.02, { tint: q.t(a * 3 + f + 14, 0.95), uv: 2.2 }); q.hexa('block', [[a - 0.2, 2.3, f * 0.36], [a + 0.2, 2.3, f * 0.36], [a - 0.29, 2.52, f * 0.36], [a + 0.29, 2.52, f * 0.36], [a - 0.2, 2.3, f * 0.48], [a + 0.2, 2.3, f * 0.48], [a - 0.29, 2.52, f * 0.57], [a + 0.29, 2.52, f * 0.57]], 0.01, { tint: q.t(a * 3 + f + 20, 0.95), chip: 0.2 }); } for (const a of [-1.85, 0, 1.85]) q.hit(a - 0.2, 0, -0.48, a + 0.2, 2.5, 0.48, 'stone', 1); capping(q, -2.2, 2.2, top, -0.42, 0.42, 0.16, { mk: 'block', over: 0.1, L: [1.0, 1.6] }); capping(q.sub(0, 0, 0, 3), -2.2, 1.3, top + 0.16, -0.42, 0.42, 0.2, { mk: 'block', over: 0.18, L: [1.0, 1.6] }); },
    B(q) { this.run(q, -2.6, 2.6, -0.42, 0.42, fall(q, -2.6, 2.6, 2.52)); litter(q, 0, 2.9, -0.95, 0.95, 11, { mk: 'wall', s: 1.3, v: 0.95 }); q.blk('block', 1.7, -0.02, 0.78, 0.6, 0.22, 0.2, 0.2, 0.025, { tint: q.t(500, 0.97), chip: 0.5 }, 0.02, 0.1); },
    // (three drums of a column where they rolled)
    L(q) { const R = 0.61; for (let i = 0; i < 3; i++) { const a = -1.17 + i * 1.17, l = i === 2 ? 0.98 : 1.1, d = (q.h(i) - 0.5) * 0.06; q.geo('block', i === 2 ? G_CUT(1) : G_DRUM(), [a, R, d], [R, l, R], [0, (q.h(i + 5) - 0.5) * 0.08, -PI / 2], { tint: q.t(i + 3, 0.96), uv: 1.6 }); q.geo('block', G_CYL(), [a - l / 2 - 0.004, R, d], [0.09, 0.02, 0.09], [0, 0, PI / 2], { tint: [0.4, 0.4, 0.42] }); } q.hits([[-1.72, 0, -0.28, 1.38, 1.19, 0.28], [-1.73, 0.17, -0.47, 1.4, 1.06, 0.47], [-1.71, 0.36, -0.58, 1.43, 0.9, 0.58], [1.27, 1, -0.34, 1.65, 1.18, 0.34], [1.49, 0.73, -0.57, 1.55, 0.98, 0.57]]); for (const a of [-1.15, 0.1]) q.blk('block', a, 0, 0.62, 0.16, 0.13, 0.1, 0.2, 0.02, { tint: q.t(a * 5 + 30, 0.95) }); litter(q, 1.2, 1.9, -0.6, 0.6, 5, { mk: 'block', v: 0.95 }); },
    low(q, a0, a1, b0, b1) { balusters(q, a0, a1, b0, b1, { mk: 'block', v: 0.96 }); },
    U(q) { statueBase(q, 0.92, { mk: 'block', v: 0.97 }); },
  });

  // ---------------- the mine: cribs of timber packed with rock, lagging boards, sleepers, a tub of ore
  const WT = [1, 0.86, 0.72];
  // a wall of boards on props with the rock packed behind them, in steps
  function lagging(q, a0, a1, b0, b1, S, o) {
    let k = 0; for (const [s0, s1, h] of S) {
      if (s1 - s0 < 0.08) continue; q.box('rock', s0 + 0.02, 0, b0 + 0.11, s1 - 0.02, h - 0.04, b1 - 0.11, 0.05, { tint: q.t(k + 5, 0.62), n: 0.03, uv: 1.2 }); const n = Math.max(1, Math.round(h / 0.235)), bh = h / n;
      for (const f of [-1, 1]) for (let j = 0; j < n; j++, k++) { const y = j * bh, b = f > 0 ? b1 - 0.05 : b0 + 0.05, e = (q.h(k + 30) - 0.5) * 0.08; if (j === n - 1 && q.h(k + 31) < 0.25) continue; q.hexa('wood', [[s0 - 0.03 + e, y + 0.012, b - 0.032], [s1 + 0.03 + e, y + 0.012 + (q.h(k + 32) - 0.5) * 0.02, b - 0.032], [s0 - 0.03 + e, y + bh - 0.008, b - 0.032], [s1 + 0.03 + e, y + bh - 0.008, b - 0.032], [s0 - 0.03 + e, y + 0.012, b + 0.032], [s1 + 0.03 + e, y + 0.012, b + 0.032], [s0 - 0.03 + e, y + bh - 0.008, b + 0.032], [s1 + 0.03 + e, y + bh - 0.008, b + 0.032]], 0.008, { tint: q.t(k + 40, 0.86, WT), n: 0.006, chip: 0.2, chipS: 0.04, uv: 1.1 }); }
      const m = Math.max(1, Math.round((s1 - s0) / 0.4)); for (let i = 0; i < m; i++) q.geo('rock', G_DODE(), [lerp(s0, s1, (i + 0.5) / m), h - 0.05, (q.h(k + i + 60) - 0.5) * (b1 - b0) * 0.4], [0.24, 0.13 + 0.06 * q.h(k + i + 70), 0.22], [q.h(k + i) * 2, q.h(k + i + 9) * 6, 0], { tint: q.t(k + i, 0.85) }); q.hit(s0 + 0.02, 0, b0 + 0.03, s1 - 0.02, (o && o.up) || h, b1 - 0.03, 'wood');
    }
    const n = Math.max(1, Math.round((a1 - a0) / 1.15)), pb = (b1 - b0) / 2 + 0.145, pm = (b0 + b1) / 2, H = (a) => { for (const s of S) if (a >= s[0] - 1e-6 && a <= s[1] + 1e-6) return s[2]; return 0; }; for (let i = 0; i <= n; i++) { const a = clamp(lerp(a0, a1, i / n), a0 + 0.12, a1 - 0.12), h = Math.max(H(a - 0.1), H(a + 0.1)) + 0.1 + 0.1 * q.h(i + 90); q.hit(a - 0.06, 0, pm - pb, a + 0.06, h - 0.03, pm + pb, 'wood', 1); for (const f of [-1, 1]) q.rod('wood', [a, 0, f > 0 ? b1 + 0.06 : b0 - 0.06], [a + (q.h(i + 95) - 0.5) * 0.06, h, f > 0 ? b1 + 0.06 : b0 - 0.06], 0.095, { g: G_CYL(), one: false, tint: q.t(i + 100, 0.8, WT) }); }
  }
  // the timbers of a crib laid crosswise, course on course
  function crib(q, hw, H, k0) { const n = Math.round(H / 0.215), h = H / n; q.box('rock', -hw + 0.2, 0, -hw + 0.2, hw - 0.2, H - 0.06, hw - 0.2, 0.06, { tint: q.t(k0, 0.6), n: 0.04, uv: 1.2 }); for (let j = 0; j < n; j++) for (let i = 0; i < 3; i++) { const u = (i - 1) * (hw - 0.13), l = hw + 0.03 * q.h(j * 3 + i + k0), y = j * h, c = { tint: q.t(j * 3 + i + k0 + 1, 0.88, WT), uv: 1.1, n: 0.01, chip: 0.3, chipS: 0.045 }; if (j % 2) q.box('wood', u - 0.115, y + 0.004, -l, u + 0.115, y + h - 0.004, l, 0.018, c); else q.box('wood', -l, y + 0.004, u - 0.115, l, y + h - 0.004, u + 0.115, 0.018, c); } q.hit(-hw + 0.01, 0, -hw + 0.01, hw - 0.01, H, hw - 0.01, 'wood'); }
  field('mine', {
    st: { mk: 'rock', tr: 'wood' }, arm: 0.4, edge: 0.8,
    run(q, a0, a1, b0, b1, S) { lagging(q, a0, a1, b0, b1, S); },
    P(q, mid) { crib(q, 0.86, 3.2, 10); for (let i = 0; i < 6; i++) q.geo('rock', G_DODE(), [-0.4 + (i % 3) * 0.4, 3.12, -0.25 + Math.floor(i / 3) * 0.5], [0.26, 0.12 + 0.07 * q.h(i + 500), 0.24], [i, q.h(i + 510) * 6, 0], { tint: q.t(i + 520, 0.9) }); if (!mid) litter(q, -1.15, 1.15, -1.15, 1.15, 9, { mk: 'rock', s: 1.2 }); },
    W(q) { lagging(q, -2.2, 2.2, -0.38, 0.38, [[-2.2, 2.2, 2.55]], { up: 2.84 }); q.beam('wood', [-2.3, 2.74, 0], [2.3, 2.72, 0], 0.62, 0.22, { tint: q.t(300, 0.84, WT) }); litter(q, -2.1, 2.1, 0.55, 0.95, 7, { mk: 'rock' }); litter(q, -2.1, 2.1, -0.95, -0.55, 7, { mk: 'rock', k: 90 }); },
    B(q) { lagging(q, -2.6, 2.6, -0.4, 0.4, fall(q, -2.6, 2.6, 2.4)); litter(q, 0, 2.9, -0.95, 0.95, 18, { mk: 'rock', s: 1.5 }); q.beam('wood', [0.4, 0.1, 0.78], [2.3, 0.16, 0.6], 0.2, 0.18, { tint: q.t(310, 0.8, WT), brk: 0.4 }); },
    // (sleepers stacked for the rails)
    low(q, a0, a1, b0, b1) { const n = 6, h = LOW / n, L = a1 - a0; q.box('rock', a0 + 0.1, 0, b0 + 0.1, a1 - 0.1, LOW - 0.16, b1 - 0.1, 0.05, { tint: [0.5, 0.48, 0.46], n: 0.03, chip: 0.5 }); let k = 400; for (let j = 0; j < n; j++) { const y = j * h, c = () => ({ tint: q.t(++k, 0.72, [1, 0.85, 0.7]), uv: 1.1, n: 0.01, chip: 0.35, chipS: 0.05 }); if (j % 2 === 0) { const m = Math.max(1, Math.round(L / 1.7)), w = L / m; for (let i = 0; i < m; i++) for (const t of [0, 1, 2]) { const b = lerp(b0 + 0.13, b1 - 0.13, t / 2), d = (q.h(k + 3) - 0.5) * 0.05; q.box('wood', a0 + i * w + 0.01 + d, y + 0.004, b - 0.125, a0 + (i + 1) * w - 0.01 + d, y + h - 0.004, b + 0.125, 0.014, c()); } } else { const m = Math.max(2, Math.round(L / 0.42)); for (let i = 0; i < m; i++) { const a = lerp(a0 + 0.13, a1 - 0.13, i / (m - 1)), d = (q.h(k + 5) - 0.5) * 0.06; q.box('wood', a - 0.12, y + 0.004, b0 + d, a + 0.12, y + h - 0.004, b1 + d, 0.014, c()); } } } q.hit(a0 + 0.03, 0, b0 + 0.02, a1 - 0.03, LOW - 0.03, b1 - 0.02, 'wood'); },
    // (a tub off its rails, heaped)
    U(q) { const c = [0.75, 0.52, 0.4], I = { tint: c, chip: 0.05, chipS: 0.03 }; for (const f of [-1, 1]) q.box('iron', -1.3, 0, f * 0.42 - 0.035, 1.3, 0.1, f * 0.42 + 0.035, 0.008, { tint: [0.6, 0.46, 0.38], chip: 0 }); for (const a of [-0.9, 0, 0.9]) q.box('wood', a - 0.12, -0.02, -0.8, a + 0.12, 0.05, 0.8, 0.01, { tint: q.t(a * 3 + 5, 0.75, WT) }); for (const a of [-0.55, 0.55]) { for (const f of [-1, 1]) { q.geo('iron', G_CYL(), [a, 0.28, f * 0.42], [0.19, 0.09, 0.19], [PI / 2, 0, 0], I); q.geo('iron', G_CYL(), [a, 0.28, f * 0.48], [0.07, 0.06, 0.07], [PI / 2, 0, 0], I); } q.rod('iron', [a, 0.28, -0.5], [a, 0.28, 0.5], 0.035, I); } q.box('iron', -0.98, 0.34, -0.34, 0.98, 0.46, 0.34, 0.01, I);
      q.hexa('iron', [[-0.8, 0.44, -0.44], [0.8, 0.44, -0.44], [-1.06, 1.08, -0.68], [1.06, 1.08, -0.68], [-0.8, 0.44, 0.44], [0.8, 0.44, 0.44], [-1.06, 1.08, 0.68], [1.06, 1.08, 0.68]], 0.015, { tint: q.t(3, 0.78, [1, 0.72, 0.56]), chip: 0.1, uv: 1.2 }); for (const f of [-1, 1]) { q.box('iron', -1.1, 1.03, f * 0.68 - 0.035, 1.1, 1.12, f * 0.68 + 0.035, 0.008, I); q.box('iron', f * 1.07 - 0.035, 1.03, -0.7, f * 1.07 + 0.035, 1.12, 0.7, 0.008, I); for (const a of [-0.6, 0, 0.6]) q.beam('iron', [a * 0.8, 0.46, f * 0.46], [a, 1.05, f * 0.7], 0.06, 0.03, I); }
      for (let i = 0; i < 16; i++) { const a = -0.8 + (i % 6) * 0.32 + (q.h(i + 20) - 0.5) * 0.12, b = -0.42 + Math.floor(i / 6) * 0.42 + (q.h(i + 40) - 0.5) * 0.12, s = 0.17 + 0.09 * q.h(i + 60); q.geo('rock', G_DODE(), [a, 1.07 + 0.05 * (1 - Math.abs(a)), b], [s, s * 0.75, s], [q.h(i) * 3, q.h(i + 80) * 6, 0], { tint: q.t(i, 1.0) }); } q.hits([[-0.74, 0.18, -0.47, -0.33, 0.76, 0.47], [0.33, 0.18, -0.47, 0.74, 0.76, 0.47], [-0.94, 0.3, -0.34, 0.94, 0.67, 0.34], [-0.94, 0.67, -0.57, 0.94, 0.97, 0.57], [-1.09, 0.97, -0.69, 1.09, 1.15, 0.69]], 'metal'); q.hits([[-0.88, 1.15, -0.5, 0.88, 1.24, 0.5]]); litter(q, -1.2, 1.2, 0.75, 1.0, 5, { mk: 'rock' }); },
  });

  // ---------------- the old battlefield: a palisade of logs, a siege shield, baskets of stones, sacks of earth, a standing stone
  const LG0 = [1, 0.88, 0.74];
  function palisade(q, a0, a1, b0, b1, S) {
    const R = 0.15, n = Math.max(2, Math.round((a1 - a0) / (R * 1.94))), H = (a) => { for (const s of S) if (a >= s[0] - 1e-6 && a <= s[1] + 1e-6) return s[2]; return 0; }, m = (b0 + b1) / 2;
    const BX = []; for (let i = 0; i < n; i++) { const a = lerp(a0 + R, a1 - R, i / (n - 1)), full = Math.max(...S.map((s) => s[2])), h = H(a) + (q.h(i + 5) - 0.5) * 0.14, r = R * (0.95 + 0.12 * q.h(i + 25)), whole = h > full - 0.2, l = (q.h(i + 45) - 0.5) * 0.05; q.rod('wood', [a, -0.05, m], [a + l, h, m + l * 0.6], r, { g: G_CYL(), one: false, tint: q.t(i + 60, 0.72, LG0), uv: 1.1 }); if (whole) BX.push([a - R, 0, m - 0.135, a + R, h + 0.16, m + 0.135]); if (whole) q.geo('wood', G_CONE(), [a + l, h + 0.15, m + l * 0.6], [r * 0.97, 0.3, r * 0.97], null, { tint: q.t(i + 60, 0.82, LG0), uv: 1.1 }); else { const t = q.h(i * 3 + 80) * 6, w = 0.3 + 0.35 * q.h(i * 3 + 90); BX.push([a - R, 0, m - 0.135, a + R, h + w * 0.25, m + 0.135]); q.geo('wood', G_CUT(i % 3), [a + l, h - w * 0.08, m + l * 0.6], [r * 0.985, w, r * 0.985], [0, t, 0], { tint: q.t(i + 60, 1.0, LG0), uv: 1.1 }); if (q.h(i + 91) < 0.5) q.geo('wood', G_CONE(), [a + l - Math.cos(t) * r * 0.62, h + w * 0.5, m + l * 0.6 + Math.sin(t) * r * 0.62], [r * 0.26, w * 0.7, r * 0.2], [0, t, 0.06], { tint: q.t(i + 61, 1.15, LG0), one: true }); } }
    // (two rails lashed along it; earth thrown up against its foot on both sides)
    for (const s of S) { if (s[1] - s[0] < 0.1) continue; for (const y of [0.85, 1.95]) if (s[2] > y + 0.15) q.beam('woodDark', [s[0] - 0.04, y, m + R + 0.04], [s[1] + 0.04, y + 0.02, m + R + 0.04], 0.1, 0.13, { tint: [1, 0.86, 0.7] }); }
    snug(q, BX, Math.max(3, 2 * S.length - 1), 'wood');
    for (const y of [0.85, 1.95]) { let r = null; const put = () => { if (r) q.hit(r[0], y - 0.065, m + R - 0.02, r[1], y + 0.085, m + R + 0.085, 'wood', 1); r = null; }; for (const s of S) if (s[1] - s[0] >= 0.1 && s[2] > y + 0.15) r = r ? [r[0], s[1]] : [s[0], s[1]]; else put(); put(); }
    const k = Math.max(3, Math.round((a1 - a0) / 0.34)); for (const f of [-1, 1]) for (let i = 0; i < k; i++) { q.geo('mud', geo('mound', () => new THREE.SphereGeometry(1, 9, 5)), [lerp(a0 + 0.2, a1 - 0.2, i / (k - 1)), 0, m + f * (0.16 + 0.05 * q.h(i + f + 125))], [0.42, 0.15 + 0.07 * q.h(i + f + 120), 0.32], [0, q.h(i + 130) - 0.5, 0], { tint: q.t(i + 140, 1.25, [0.95, 1, 1.05]), uv: 1.3 }); if (q.h(i + f * 3 + 150) < 0.6) { const z = 0.07 + 0.08 * q.h(i + 160 + f); q.geo('rock', G_DODE(), [lerp(a0, a1, q.h(i + 170 + f)), z * 0.4, m + f * (0.34 + 0.12 * q.h(i + 180))], [z * 1.3, z, z], [i, q.h(i + 190) * 6, 0], { tint: q.t(i + 200, 0.9) }); } } q.hit(a0, 0, m - 0.36, a1, 0.17, m + 0.36);
  }
  // a wicker basket of stones
  function gabion(q, a, b, R, h, k) {
    const w = 11; q.geo('woodDark', G_CYL(), [a, h * 0.47, b], [R * 0.95, h * 0.94, R * 0.95], null, { tint: [0.5, 0.42, 0.34], uv: 0.6 }); for (let j = 0; j < w; j++) q.geo('wood', geo('hoop', () => new THREE.TorusGeometry(1, 0.075, 5, 18)), [a, 0.06 + j * (h * 0.9) / (w - 1), b], [R * (j % 2 ? 0.985 : 0.955), R * (j % 2 ? 0.985 : 0.955), R * 0.62], [PI / 2, j * 0.4, 0], { tint: q.t(k + j, 0.7, [1, 0.86, 0.68]), uv: 0.6 });
    for (let i = 0; i < 11; i++) { const t = i / 11 * 2 * PI + k; q.rod('wood', [a + Math.cos(t) * R, 0, b + Math.sin(t) * R], [a + Math.cos(t) * R * 1.01, h + 0.05 + 0.08 * q.h(k + i + 20), b + Math.sin(t) * R * 1.01], 0.022, { tint: q.t(k + i, 0.8, [1, 0.86, 0.68]) }); } for (let i = 0; i < 9; i++) { const t = i * 2.4, r = R * 0.62 * Math.sqrt(i / 9), s = 0.16 + 0.07 * q.h(k + i + 40); q.geo('rock', G_DODE(), [a + Math.cos(t) * r, h - 0.02, b + Math.sin(t) * r], [s, s * 0.8, s], [i, q.h(k + i + 50) * 6, 0], { tint: q.t(k + i + 60, 0.95) }); }
  }
  field('battlefield', {
    st: { mk: 'rock', tr: 'wood' }, arm: 0.44, edge: 0.5,
    run(q, a0, a1, b0, b1, S) { palisade(q, a0, a1, b0, b1, S); },
    // (a standing stone, a shaft or two in the ground by it)
    P(q, mid) { const H = 3.4 + 0.4 * q.h(3), k = mid ? 1 : Math.floor(q.h(5) * 3); q.geo('rock', G_STAND(k), [0, H / 2 - 0.12, 0], [0.84, H, 0.92], [0.02, 0.2 * (q.h(6) - 0.5), 0.03 * (q.h(7) - 0.5)], { tint: q.t(8, 1.1), uv: 2 }); for (let i = 0; i < 8; i++) { const t = i / 8 * 2 * PI + q.h(i + 20), z = 0.14 + 0.12 * q.h(i + 30); q.geo('rock', G_DODE(), [Math.cos(t) * 0.78, z * 0.35, Math.sin(t) * 0.72], [z * 1.3, z, z], [i, t, 0], { tint: q.t(i + 40, 0.95) }); }
      q.rind(G_STAND(k), [0, H / 2 - 0.12, 0], [0.84, H, 0.92], [0.02, 0.2 * (q.h(6) - 0.5), 0.03 * (q.h(7) - 0.5)], [0, 0.2, 0.42, 0.62, 0.78, 0.88].map((t) => t * H), [3, 3, 3, 3, 2]); if (!mid) for (let i = 0; i < 4; i++) { const t = i * 1.7 + q.h(i) * 0.8, a = Math.cos(t) * 1.05, b = Math.sin(t) * 1.05; q.rod('wood', [a, -0.05, b], [a + (q.h(i + 5) - 0.5) * 0.5, 0.62, b + (q.h(i + 9) - 0.5) * 0.5], 0.012, { tint: [0.9, 0.76, 0.6] }); } },
    // (a siege shield of thick boards on its props)
    W(q) {
      const BX = [], n = 16, w = 4.4 / n; for (let i = 0; i < n; i++) { const a = -2.2 + i * w, h = 2.62 + 0.18 * (q.h(i + 5) - 0.5) - (q.h(i + 25) < 0.12 ? 0.4 : 0); BX.push([a, 0.03, -0.09, a + w, h + 0.01, 0.055]); q.hexa('wood', [[a + 0.006, 0.05, -0.09], [a + w - 0.006, 0.05, -0.09], [a + 0.006, h, -0.09], [a + w - 0.006, h + 0.06 * (q.h(i + 45) - 0.5), -0.09], [a + 0.006, 0.05, 0.05], [a + w - 0.006, 0.05, 0.05], [a + 0.006, h, 0.05], [a + w - 0.006, h + 0.04, 0.05]], 0.012, { tint: q.t(i + 60, 0.76, LG0), chip: 0.3, chipS: 0.05, uv: 1.1 }); }
      for (const y of [0.55, 2.05]) { q.beam('woodDark', [-2.24, y, 0.13], [2.24, y, 0.13], 0.16, 0.2, { tint: [1.05, 0.9, 0.74] }); q.box('iron', -2.21, y - 0.05, -0.115, 2.21, y + 0.05, -0.09, 0, { tint: [0.6, 0.48, 0.4], chip: 0 }); for (let i = 0; i < 9; i++) q.geo('iron', G_SPH(), [-2.0 + i * 0.5, y, -0.12], [0.03, 0.03, 0.025], null, { tint: [0.6, 0.48, 0.4], one: true }); }
      for (const a of [-1.75, 0, 1.75]) { q.beam('wood', [a, 0.04, 0.55], [a, 2.1, 0.16], 0.15, 0.15, { tint: q.t(a * 3 + 90, 0.78, LG0) }); q.beam('wood', [a, 0.09, -0.1], [a, 0.09, 0.62], 0.16, 0.18, { tint: q.t(a * 3 + 95, 0.74, LG0) }); q.hit(a - 0.08, 0, 0.22, a + 0.08, 1, 0.53, 'wood', 1); q.hit(a - 0.08, 1, 0.05, a + 0.08, 2, 0.34, 'wood', 1); } snug(q, BX, 6, 'wood'); for (const y of [0.55, 2.05]) q.hit(-2.22, y - 0.1, 0.05, 2.22, y + 0.1, 0.2, 'wood');
      for (let i = 0; i < 9; i++) { const a = -2 + 4 * q.h(i + 200), y = 0.7 + 1.6 * q.h(i + 220), l = 0.42; q.rod('wood', [a, y, -0.1], [a + (q.h(i + 240) - 0.5) * 0.12, y + 0.08, -0.1 - l], 0.009, { tint: [0.95, 0.82, 0.66] }); q.geo('cloth', G_CONE(), [a, y + 0.075, -0.1 - l + 0.04], [0.025, 0.1, 0.025], [PI / 2, 0, 0], { tint: [1.6, 1.5, 1.4], one: true }); }
    },
    B(q) { palisade(q, -2.6, 2.6, -0.44, 0.44, fall(q, -2.6, 2.6, 2.45)); for (const [a, b, t, l] of [[1.3, 0.78, 0.12, 1.7], [1.8, -0.72, -0.2, 1.4]]) { const c = Math.cos(t) * l / 2, s = Math.sin(t) * l / 2; q.rod('wood', [a - c, 0.13, b - s], [a + c, 0.15, b + s], 0.14, { g: G_CYL(), one: false, tint: q.t(a * 9 | 0, 0.74, LG0), uv: 1.1 }); q.geo('wood', G_CONE(), [a + c + Math.cos(t) * 0.13, 0.15, b + s + Math.sin(t) * 0.13], [0.135, 0.28, 0.135], [0, -t, -PI / 2], { tint: q.t(a * 9 | 0, 0.84, LG0) }); } },
    low(q, a0, a1, b0, b1) { const L = a1 - a0, R = Math.min(0.58, (b1 - b0) / 2 + 0.06), n = Math.max(1, Math.round(L / (R * 2.02))), m = (b0 + b1) / 2; for (let i = 0; i < n; i++) { const a = a0 + L * (i + 0.5) / n; gabion(q, a, m, R, LOW - 0.08, 300 + i * 23); for (const [u, v, y0, y1] of [[0.89, 0.5, 0, 1.17], [0.7, 0.72, 0, 1.17], [0.5, 0.89, 0, 1.17], [0.5, 0.5, 1.17, 1.27]]) q.hit(a - R * u, y0, m - R * v, a + R * u, y1, m + R * v, 'wood'); } if (n > 1) q.hit(a0 + R, 0, m - R * 0.45, a1 - R, LOW - 0.1, m + R * 0.45, 'wood'); },
    // (sacks of earth, course on course)
    U(q) { let k = 0; const n = 7, h = LOW / n, BAG = geo('bag', () => { const g = new THREE.SphereGeometry(1, 10, 6), p = g.attributes.position, f = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e); for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i), 0.55), f(p.getY(i), 0.62), f(p.getZ(i), 0.6)); g.computeVertexNormals(); return g; }); for (let j = 0; j < n; j++) { const sh = j * 0.035, A = 1.12 - sh, Bm = 0.86 - sh, na = 4, nb = 3; const bag = (a, b, ry) => { k++; q.geo('bone', BAG, [a, (j + 0.5) * h + (q.h(k) - 0.5) * 0.012, b], [0.32, h * 0.62, 0.19], [(q.h(k + 90) - 0.5) * 0.1, ry + (q.h(k + 30) - 0.5) * 0.14, (q.h(k + 60) - 0.5) * 0.08], { tint: q.t(k, 0.34, [1.0, 0.86, 0.68]), uv: 0.7 }); }; if (j % 2) { for (let i = 0; i < na; i++) for (const f of [-1, 1]) bag(lerp(-A + 0.3, A - 0.3, i / (na - 1)), f * (Bm - 0.18), 0); for (const f of [-1, 1]) bag(f * (A - 0.18), 0, PI / 2); if (j === n - 2 || j === n - 1) for (let i = 0; i < 3; i++) bag(-0.5 + i * 0.5, 0, 0); } else { for (let i = 0; i < nb; i++) for (const f of [-1, 1]) bag(f * (A - 0.32), lerp(-Bm + 0.18, Bm - 0.18, i / (nb - 1)), 0); for (let i = 0; i < 2; i++) for (const f of [-1, 1]) bag(-0.24 + i * 0.5, f * (Bm - 0.3), PI / 2); if (j === n - 1) for (let i = 0; i < 2; i++) for (const e of [-0.16, 0.16]) bag(-0.24 + i * 0.5, e, PI / 2); } } q.box('mud', -0.8, 0, -0.55, 0.8, LOW - 0.12, 0.55, 0, { tint: q.t(500, 0.9), chip: 0 }); q.hits([[-0.99, 0, -0.74, 0.99, 0.2, 0.74], [-1.06, 0.2, -0.81, 1.06, 0.32, 0.81], [-0.99, 0.32, -0.76, 0.99, 0.67, 0.76], [-0.92, 0.32, -0.69, 0.92, 1.03, 0.69], [-0.85, 0.67, -0.62, 0.85, 1.23, 0.62], [-0.88, 0.67, -0.54, 0.88, 1.18, 0.54]]); },
  });

  // ---------------- rock: the bottom of the great shaft (its winding gear and iron), the sea of pillars (basalt columns)
  field('shaft', {
    st: { mk: 'rock', tr: 'trim' }, arm: 0.5, edge: 0.5,
    run(q, a0, a1, b0, b1, S) { crag(q, a0, a1, b0, b1, S, { most: S.length === 1 ? 1 : S.length + 1, whole: S.length === 3 }); },
    // (a pillar left in the digging, hooped with iron and bolted)
    P(q, mid) { const H = 3.3 + 0.4 * q.h(2); crag(q, -0.74, 0.74, -0.7, 0.7, [[-0.74, 0.74, H]], { k: 30, most: 2 }); for (const y of [0.85, 1.95]) { q.hit(-0.83, y, -0.79, 0.83, y + 0.13, 0.79, 'metal'); const c = { tint: [0.62, 0.48, 0.4], chip: 0 }; for (const [sa, sb] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { q.box('iron', sa * 0.82 - (sa ? 0.02 : 0.84), y, sb * 0.78 - (sb ? 0.02 : 0.8), sa * 0.82 + (sa ? 0.02 : 0.84), y + 0.13, sb * 0.78 + (sb ? 0.02 : 0.8), 0.004, c); for (const u of [-0.45, 0.1, 0.5]) q.blk('wood', sa ? sa * 0.76 : u, y - 0.09, sb ? sb * 0.72 : u, sa ? 0.04 : 0.06, y + 0.24, sb ? 0.04 : 0.06, 0, 0.006, { tint: q.t(u * 9 + sa * 3 + sb + 60, 0.85, WT) }); } } if (!mid) litter(q, -1.1, 1.1, -1.1, 1.1, 8, { mk: 'rock', s: 1.2 }); },
    // (a rib of rock shored with old rails)
    W(q) { crag(q, -2.2, 2.2, -0.46, 0.46, [[-2.2, -0.4, 2.55], [-0.4, 1.3, 2.9], [1.3, 2.2, 2.4]], { most: 8 }); for (const f of [-1, 1]) { for (const a of [-1.3, 0.1, 1.4]) { q.beam('iron', [a, 0, f * 0.65], [a, 2.5, f * 0.55], 0.09, 0.12, { tint: [0.62, 0.48, 0.4], chip: 0 }); q.beam('iron', [a, 0, f * 0.65], [a, 2.5, f * 0.55], 0.13, 0.03, { tint: [0.55, 0.43, 0.36], chip: 0 }); } q.beam('wood', [-1.9, 1.75, f * 0.65], [1.95, 1.8, f * 0.65], 0.12, 0.24, { tint: q.t(80 + f, 0.8, WT) }); q.hit(-1.9, 1.65, f * 0.42, 1.95, 1.9, f * 0.7, 'wood'); for (const a of [-1.3, 0.1, 1.4]) { q.hit(a - 0.07, 0, f * 0.42, a + 0.07, 1.2, f * 0.69, 'metal'); q.hit(a - 0.07, 1.2, f * 0.42, a + 0.07, 2.4, f * 0.63, 'metal'); } } litter(q, -2.1, 2.1, 0.7, 1.0, 6, { mk: 'rock' }); },
    B(q) { crag(q, -2.6, 2.6, -0.48, 0.48, fall(q, -2.6, 2.6, 2.4)); litter(q, 0, 2.9, -1, 1, 14, { mk: 'rock', s: 1.5 }); },
    // (the drum of a winding engine in its frame, rope still on it)
    L(q) { const c = [0.68, 0.5, 0.4], I = { tint: c, chip: 0 }; for (const f of [-1, 1]) q.beam('wood', [-1.72, 0.12, f * 0.42], [1.72, 0.12, f * 0.42], 0.22, 0.24, { tint: q.t(3 + f, 0.78, WT) }); for (const a of [-1.45, 1.45]) { q.box('wood', a - 0.13, 0.22, -0.5, a + 0.13, 0.98, 0.5, 0.02, { tint: q.t(a * 3 + 9, 0.8, WT) }); q.box('iron', a - 0.15, 0.55, -0.2, a + 0.15, 0.95, 0.2, 0.02, I); q.beam('wood', [a, 0.1, -0.56], [a, 0.1, 0.56], 0.2, 0.2, { tint: q.t(a * 3 + 12, 0.75, WT) }); } q.rod('iron', [-1.7, 0.7, 0], [1.7, 0.7, 0], 0.07, I); q.rod('wood', [-1.2, 0.7, 0], [1.2, 0.7, 0], 0.42, { g: G_DRUM(), one: false, tint: q.t(20, 0.75, WT) }); for (const a of [-1.22, 1.22]) q.rod('iron', [a - 0.03, 0.7, 0], [a + 0.03, 0.7, 0], 0.54, { g: G_DRUM(), one: false, tint: c }); for (let i = 0; i < 26; i++) q.geo('wood', geo('rope', () => new THREE.TorusGeometry(1, 0.085, 5, 18)), [-0.95 + i * 0.066, 0.7, 0], [0.45, 0.45, 0.45], [0, PI / 2, 0], { tint: q.t(i + 30, 0.85, [1.05, 0.92, 0.72]), uv: 0.5 }); q.rod('wood', [0.75, 0.32, 0.36], [1.1, 0.03, 0.95], 0.035, { tint: [1, 0.88, 0.7] }); q.hits([[-1.7, 0, -0.52, 1.7, 0.26, -0.31], [-1.7, 0, 0.31, 1.7, 0.26, 0.52], [-1.57, 0.21, -0.49, -1.19, 0.98, 0.49], [1.19, 0.21, -0.49, 1.57, 0.98, 0.49]], 'wood'); q.lie(-1.24, 1.24, 0.7, 0, 0.475, 'wood'); },
    low(q, a0, a1, b0, b1) { crag(q, a0, a1, b0, b1, [[a0, a1, LOW + 0.08]], { k: 200, most: 1 }); },
    U(q) { crag(q, -1.08, 1.08, -0.78, 0.78, [[-1.08, 1.08, LOW + 0.08]], { k: 300 }); q.rod('iron', [0.35, 0.9, 0.1], [0.42, 1.5, 0.16], 0.028, { tint: [0.62, 0.48, 0.4] }); q.geo('iron', G_LINK(), [0.42, 1.47, 0.16], [0.09, 0.09, 0.09], null, { tint: [0.62, 0.48, 0.4] }); litter(q, -1.2, 1.2, -1.0, 1.0, 8, { mk: 'rock', s: 1.2 }); },
  });
  // six-sided columns packed side by side, each broken off at its own height (rows over b, S the steps along)
  const G_HEX = () => geo('hex', () => { const g = new THREE.CylinderGeometry(1, 1.02, 1, 6, 1).toNonIndexed(); g.computeVertexNormals(); return g; });
  function basalt(q, a0, a1, b0, b1, S, o) {
    const R = (o && o.R) || 0.3, da = R * 1.5, db = R * Math.sqrt(3), na = Math.max(1, Math.round((a1 - a0 - R * 0.5) / da)), H = (a) => { for (const s of S) if (a >= s[0] - 1e-6 && a <= s[1] + 1e-6) return s[2]; return 0; }, m = (b0 + b1) / 2, nb = Math.max(1, Math.round((b1 - b0) / db)), hb = Math.max((b1 - b0) / 2, (nb + (na > 1 ? 0.5 : 0)) * db * 0.5 - 0.02) + 0.09, BX = []; let k = (o && o.k) || 0;
    for (let i = 0; i < na; i++) { const a = a0 + R + (na > 1 ? (a1 - a0 - 2 * R) * i / (na - 1) : 0), odd = i % 2; for (let j = 0; j < nb + odd; j++, k++) { const b = m + (j - (nb + odd - 1) / 2) * db; if (Math.abs(b - m) > (b1 - b0) / 2 + 0.12) continue; const h = H(clamp(a, a0 + 0.01, a1 - 0.01)) + (q.h(k + 5) - 0.6) * 0.16, r = R * (0.96 + 0.05 * q.h(k + 25)), ah = (a1 - a0 - 2 * R) / Math.max(1, na - 1) / 2; BX.push([i ? a - ah : a - R * 0.8, 0, j ? b - db / 2 : m - hb, i < na - 1 ? a + ah : a + R * 0.8, h - 0.03, j < nb + odd - 1 ? b + db / 2 : m + hb]); if (odd) { const l = BX[BX.length - 1]; if (j === 0) { l[6] = 1; l[7] = a; l[8] = h; } else if (j === nb) BX.find((c) => c[6] && c[7] === a)[4] = (h + BX.find((c) => c[6] && c[7] === a)[8]) / 2; } let y = -0.05, c = 0; while (y < h - 0.05) { const e = Math.min(h, y + 0.5 + 0.7 * q.h(k * 3 + c + 45)), d = (q.h(k * 3 + c + 65) - 0.5) * 0.02; q.geo('rock', G_HEX(), [a + d, (y + e) / 2, b - d], [r, e - y - 0.012, r], [0, PI / 6 + PI / 6, 0], { tint: q.t(k * 3 + c + 85, 1.25, [0.98, 1, 1.05]), uv: 1.6 }); y = e; c++; } } }
    // (its rows; and where every other column has one more, that column by itself: they stand out a hand, too close to one another to catch on.
    // mid: the two in the middle of the room, one of each - half as far out for both, as it is to be the same from either side)
    const IN = [], OUT = [], hi = nb * db / 2, W2 = R * 0.7; for (const c of BX) (c[6] ? OUT : IN).push(c);
    const flat = [], n1 = Math.max(1, (o && o.most || 99) - OUT.length); if (na > 1 && !(o && o.flat)) { for (const c of IN) flat.push([c[0], 0, m - hi, c[3], c[4], m + hi]); const sb = hi + db / 2 - 0.02 - (o && o.mid ? db / 4 : 0); for (const c of OUT) q.hit(o && o.mid ? a0 + 0.08 : c[7] - W2, 0, m - sb, o && o.mid ? a1 - 0.08 : c[7] + W2, c[4], m + sb); snug(q, flat, Math.min(n1, S.length + ((o && o.more) || 0)), 'stone'); }
    else snug(q, BX.map((c) => c.slice(0, 6)), S.length, 'stone', [0.4, 0.2]);
  }
  field('pillars', {
    st: { mk: 'rock', tr: 'trim' }, arm: 0.5, edge: 0.6,
    run(q, a0, a1, b0, b1, S) { basalt(q, a0, a1, b0, b1, S, { mid: a1 - a0 < 1.1 }); },
    P(q, mid) { const h = 3.4 + 0.4 * q.h(1); basalt(q, -0.8, 0.8, -0.76, 0.76, [[-0.8, 0.8, h]], { R: 0.31, k: 40 }); if (!mid) litter(q, -1.15, 1.15, -1.15, 1.15, 8, { mk: 'rock', s: 1.2, v: 1.1 }); },
    W(q) { basalt(q, -2.2, 2.2, -0.5, 0.5, [[-2.2, 2.2, H3]]); litter(q, -2.1, 2.1, 0.65, 0.98, 6, { mk: 'rock', v: 1.1 }); litter(q, -2.1, 2.1, -0.98, -0.65, 6, { mk: 'rock', v: 1.1, k: 90 }); },
    B(q) { basalt(q, -2.6, 2.6, -0.5, 0.5, fall(q, -2.6, 2.6, 2.5)); litter(q, 0, 2.9, -1, 1, 14, { mk: 'rock', s: 1.4, v: 1.1 }); q.geo('rock', G_HEX(), [1.9, 0.24, 0.86], [0.27, 0.9, 0.27], [0, 0.3, PI / 2], { tint: q.t(900, 1.25, [0.98, 1, 1.05]), uv: 1.6 }); },
    low(q, a0, a1, b0, b1) { basalt(q, a0, a1, b0, b1, [[a0, a1, LOW]], { k: 300, flat: a1 - a0 < 3 }); },
    U(q) { basalt(q, -1.1, 1.1, -0.78, 0.78, [[-1.1, 1.1, LOW]], { k: 200, R: 0.32 }); litter(q, -1.2, 1.2, 0.95, 1.05, 4, { mk: 'rock', v: 1.1 }); },
  });

  // ---------------- the dead power station: poured concrete with its bars bared, switchboards, a transformer, pipes, a pump
  const RB = { tint: [0.95, 0.8, 0.7] };
  function concrete(q, a0, a1, b0, b1, S) {
    const BX = []; let k = 0; const T = S.map((s) => s[2]); S.forEach(([s0, s1, h], i) => { const L = s1 - s0; if (L < 0.06) return; const n = Math.max(1, Math.round(L / 1.1)), hi = Math.max(...T) - 0.05, r = h < hi ? 0.16 : 0.01; for (let j = 0; j < n; j++, k++) { const u0 = s0 + L * j / n, u1 = s0 + L * (j + 1) / n, d = [0, 1, 2, 3].map((e) => r * (q.h(k * 5 + e) - 0.55)); { const um = (u0 + u1) / 2, l = (d[0] + d[2]) / 2, e = (d[1] + d[3]) / 2; BX.push([u0, 0, b0, um, h + lerp(l, e, 0.25), b1], [um, 0, b0, u1, h + lerp(l, e, 0.75), b1]); } q.hexa('pconc', [[u0, -0.01, b0], [u1, -0.01, b0], [u0, h + d[0], b0], [u1, h + d[1], b0], [u0, -0.01, b1], [u1, -0.01, b1], [u0, h + d[2], b1], [u1, h + d[3], b1]], 0.02, { tint: q.t(i, 0.86), n: r ? 0.012 : 0.004, chip: 0.4, chipS: 0.1, uv: 2.2 }); if (h < hi) for (let e = 0; e < 3; e++) { const a = lerp(u0, u1, (e + 0.5) / 3), b = (e % 2 ? 0.6 : -0.6) * (b1 - b0) / 2, l = 0.2 + 0.45 * q.h(k * 5 + e + 40); q.rod('prust', [a, h - 0.1, b], [a + (q.h(k + e + 50) - 0.5) * 0.3, h + l, b + (q.h(k + e + 60) - 0.5) * 0.25], 0.013, RB); } } }); for (const c of BX) c[4] -= 0.03; snug(q, BX, 2 * S.length, 'stone', null, 0.035);
    // (the marks of the shuttering's bolts, two rows)
    for (const f of [-1, 1]) for (const y of [0.55, 1.65]) for (let a = a0 + 0.35; a < a1 - 0.2; a += 0.75) { const h = (S.find((s) => a >= s[0] && a <= s[1]) || [0, 0, 0])[2]; if (h > y + 0.2) q.geo('dark', G_CYL(), [a, y, (f > 0 ? b1 : b0) + f * 0.001], [0.022, 0.012, 0.022], [PI / 2, 0, 0], { one: true }); }
  }
  const dial = (q, a, y, b, f, R, k) => { q.rod('pcast', [a, y, b], [a, y, b + f * 0.035], R * 1.12, { g: G_CYL(), tint: [0.7, 0.7, 0.7] }); q.geo('pdial', geo('dial' + (k & 3), () => { const g = new THREE.CircleGeometry(1, 16), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.46 + 0.02 + (k & 1) * 0.5, u.getY(i) * 0.46 + 0.02 + ((k >> 1) & 1) * 0.5); return g; }), [a, y, b + f * 0.037], [R, R, 1], [0, f > 0 ? 0 : PI, 0], { world: false, one: true }); };
  field('plant', {
    st: { mk: 'pconc', tr: 'pconc' }, arm: 0.36, edge: 0.6,
    run(q, a0, a1, b0, b1, S) { concrete(q, a0, a1, b0, b1, S); },
    // (a transformer: the tank between its fins, the drum over it, three bushings; in the middle of the ruin a stanchion on its base)
    P(q, mid) {
      if (mid) { q.sq('pconc', 0, 0, 0.8, -0.01, 0.8, 0.5, 0.03, { tint: q.t(1, 0.9), chip: 0.4 }); q.sq('prust', 0, 0, 0.5, 0.5, 0.5, 0.54, 0, { tint: [0.9, 0.85, 0.8], chip: 0 }); for (const f of [-1, 1]) q.box('prust', f * 0.32 - 0.035, 0.54, -0.42, f * 0.32 + 0.035, 3.7, 0.42, 0.004, { tint: q.t(3 + f, 1.0), chip: 0, uv: 1 }); q.box('prust', -0.3, 0.54, -0.035, 0.3, 3.7, 0.035, 0, { tint: q.t(6, 0.95), chip: 0, uv: 1 }); for (const y of [1.2, 2.2, 3.2]) q.box('prust', -0.38, y - 0.09, -0.43, 0.38, y + 0.09, 0.43, 0.004, { tint: q.t(y * 5 | 0, 0.9), chip: 0 }); for (const sa of [-1, 1]) for (const sb of [-1, 1]) q.geo('prust', G_CYL(), [sa * 0.42, 0.57, sb * 0.42], [0.045, 0.09, 0.045], null, { tint: [0.8, 0.75, 0.7], one: true }); q.hit(-0.8, 0, -0.8, 0.8, 0.5, 0.8); q.hit(-0.36, 0.5, -0.42, 0.36, 3.7, 0.42, 'metal'); return; }
      const P = [0.52, 0.58, 0.54], pt = (k, v) => ({ tint: q.t(k, v || 0.9, P), chip: 0.05, chipS: 0.02, n: 0.002, uv: 1.4 }); q.sq('pconc', 0, 0, 0.94, -0.01, 0.94, 0.24, 0.03, { tint: q.t(1, 0.9), chip: 0.4 }); q.box('ppaint', -0.62, 0.3, -0.42, 0.62, 2.1, 0.42, 0.02, pt(2)); q.box('ppaint', -0.7, 2.1, -0.5, 0.7, 2.2, 0.5, 0.01, pt(3, 1)); for (const f of [-1, 1]) q.box('prust', -0.62, 0.24, f * 0.3 - 0.06, 0.62, 0.32, f * 0.3 + 0.06, 0, { tint: [0.9, 0.85, 0.8], chip: 0 });
      for (const f of [-1, 1]) { for (let i = 0; i < 9; i++) { const a = -0.56 + i * 0.14; q.box('ppaint', a - 0.018, 0.5, f * 0.46, a + 0.018, 1.95, f * 0.8, 0.006, pt(10 + i, 0.85)); } for (const y of [0.56, 1.88]) q.rod('ppaint', [-0.6, y, f * 0.62], [0.6, y, f * 0.62], 0.05, { g: G_CYL(), tint: q.t(20, 0.9, P) }); } for (const f of [-1, 1]) for (let i = 0; i < 5; i++) { const b = -0.3 + i * 0.15; q.box('ppaint', f > 0 ? 0.64 : -0.86, 0.55, b - 0.016, f > 0 ? 0.86 : -0.64, 1.9, b + 0.016, 0.006, pt(30 + i, 0.85)); }
      q.rod('ppaint', [-0.6, 2.62, -0.24], [0.6, 2.62, -0.24], 0.2, { g: G_DRUM(), one: false, tint: q.t(40, 0.95, P) }); for (const a of [-0.4, 0.4]) q.box('ppaint', a - 0.04, 2.2, -0.34, a + 0.04, 2.5, -0.14, 0, pt(41)); q.rod('prust', [0.2, 2.2, -0.05], [0.2, 2.5, -0.2], 0.035, RB); for (const a of [-0.42, 0, 0.42]) { for (let i = 0; i < 6; i++) q.geo('pporc', G_CONE(), [a, 2.27 + i * 0.12, 0.2], [0.13 - i * 0.009, 0.13, 0.13 - i * 0.009], null, { tint: q.t(50 + i, 0.8, [0.75, 0.5, 0.38]) }); q.rod('pcopper', [a, 2.9, 0.2], [a, 3.12, 0.2], 0.022, { tint: [0.9, 0.85, 0.8] }); } q.geo('psign', geo('sign0', () => { const g = new THREE.PlaneGeometry(1, 1), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.5, 0.5 + u.getY(i) * 0.5); return g; }), [0.2, 1.3, 0.81], [0.3, 0.3, 1], null, { world: false, one: true });
      q.hits([[-0.92, 0, -0.93, 0.92, 0.23, 0.93]]); q.hits([[-0.63, 0.23, -0.45, 0.63, 2.24, 0.45], [-0.6, 0.52, -0.78, 0.6, 1.94, 0.78], [-0.83, 0.58, -0.34, 0.83, 1.88, 0.34], [-0.62, 2.44, -0.4, 0.62, 2.78, -0.08]], 'metal'); q.hits([[-0.48, 2.24, 0.14, -0.33, 2.85, 0.26], [-0.07, 2.24, 0.12, 0.07, 2.88, 0.27], [0.33, 2.24, 0.14, 0.48, 2.85, 0.26]]);
    },
    // (a row of switchboards back to back, a tray of cable along the top)
    W(q) {
      const P = [0.62, 0.66, 0.62], n = 5, w = 4.3 / n; q.box('pconc', -2.24, -0.01, -0.54, 2.24, 0.16, 0.54, 0.02, { tint: q.t(1, 0.9), uv: 2 }); for (let i = 0; i < n; i++) { const a = -2.15 + i * w, h = 2.32; q.box('ppaint', a + 0.006, 0.16, -0.42, a + w - 0.006, h, 0.42, 0.01, { tint: q.t(i + 3, 0.86, P), n: 0.001, chip: 0.02, uv: 1.4 });
        for (const f of [-1, 1]) { const open = q.h(i * 2 + f + 20) < 0.14, b = f * 0.42; if (open) { q.box('dark', a + 0.05, 0.24, b - 0.004, a + w - 0.05, h - 0.1, b + 0.008, 0, { n: 0, chip: 0 }); for (let j = 0; j < 5; j++) q.rod('prub', [a + 0.12 + j * 0.13, 0.3, b + f * 0.02], [a + 0.14 + j * 0.12, h - 0.3, b + f * 0.02], 0.016, { tint: [1, 0.8 - j * 0.1, 0.7] }); } else { q.box('ppaint', a + 0.05, 0.24, b - 0.01, a + w - 0.05, 1.3, b + 0.02, 0.008, { tint: q.t(i + f + 30, 0.92, P), n: 0.001, chip: 0.04, uv: 1.4 }); q.box('ppanel', a + 0.05, 1.36, b - 0.01, a + w - 0.05, h - 0.08, b + 0.02, 0.008, { tint: q.t(i + f + 34, 0.9), n: 0.001, chip: 0, uv: 1 }); for (const u of [0.28, 0.6]) dial(q, a + u, 1.98, b + f * 0.02, f, 0.11, i + (u > 0.5 ? 1 : 0)); q.box('pcast', a + 0.36, 1.46, b + f * 0.02 - 0.02, a + 0.5, 1.72, b + f * 0.02 + 0.02, 0.006, { tint: [0.6, 0.6, 0.6], chip: 0 }); q.rod('pcast', [a + 0.43, 1.55, b + f * 0.04], [a + 0.43, 1.7, b + f * 0.13], 0.017, { tint: [0.5, 0.2, 0.16] }); q.box('pcast', a + w - 0.16, 0.7, b + f * 0.02 - 0.015, a + w - 0.12, 0.88, b + f * 0.02 + 0.015, 0, { tint: [0.6, 0.6, 0.6], chip: 0 }); } } }
      q.box('prust', -2.2, 2.42, -0.3, 2.2, 2.45, 0.3, 0, { tint: [0.9, 0.85, 0.8], chip: 0 }); for (const f of [-1, 1]) q.box('prust', -2.2, 2.42, f * 0.3 - 0.012, 2.2, 2.56, f * 0.3 + 0.012, 0, { tint: [0.9, 0.85, 0.8], chip: 0 }); for (const a of [-1.8, -0.6, 0.6, 1.8]) q.box('prust', a - 0.03, 2.32, -0.28, a + 0.03, 2.42, 0.28, 0, { tint: [0.9, 0.85, 0.8], chip: 0 }); for (let i = 0; i < 8; i++) q.rod('prub', [-2.3 + 0.2 * q.h(i + 60), 2.5 + 0.03 * (i % 2), -0.24 + i * 0.068], [2.3 - 0.3 * q.h(i + 70), 2.5 + 0.03 * ((i + 1) % 2), -0.24 + i * 0.068], 0.034, { tint: [1, 1, 1] }); q.hit(-2.24, 0, -0.54, 2.24, 0.16, 0.54); q.hit(-2.15, 0.16, -0.43, 2.15, 2.32, 0.43, 'metal'); q.hit(-2.2, 2.32, -0.3, 2.2, 2.54, 0.3, 'metal');
    },
    B(q) { concrete(q, -2.6, 2.6, -0.34, 0.34, fall(q, -2.6, 2.6, 2.5)); litter(q, 0, 2.9, -0.95, 0.95, 15, { mk: 'pconc', s: 1.5 }); for (let i = 0; i < 4; i++) { const a = 0.6 + i * 0.5; q.rod('prust', [a, 0.03, 0.6 + 0.1 * i], [a + 0.7, 0.05 + 0.1 * q.h(i), 0.8 - 0.12 * i], 0.013, RB); } },
    // (a main of concrete pipe on its blocks)
    L(q) { const R = 0.55, y = 0.68, G1 = () => geo('hume', () => new THREE.LatheGeometry([[0.8, -0.5], [1, -0.5], [1, 0.36], [1.14, 0.4], [1.14, 0.5], [0.86, 0.5], [0.8, 0.44], [0.8, -0.5]].map((p) => new THREE.Vector2(p[0], p[1])), 26)); for (const a of [-0.88, 0.88]) { q.geo('pconc', G1(), [a, y, 0], [R, 1.72, R], [0, 0, -PI / 2], { tint: q.t(a * 5 + 9, 0.86), uv: 1.8 }); for (const u of [-0.5, 0.45]) for (const f of [-1, 1]) q.hexa('wood', [[a + u - 0.09, 0, f * 0.16], [a + u + 0.09, 0, f * 0.16], [a + u - 0.09, 0.15, f * 0.16], [a + u + 0.09, 0.15, f * 0.16], [a + u - 0.09, 0, f * 0.52], [a + u + 0.09, 0, f * 0.52], [a + u - 0.09, 0.36, f * 0.52], [a + u + 0.09, 0.36, f * 0.52]], 0.01, { tint: q.t(u * 9 + 20, 0.8, WT) }); } for (const [a, e] of [[-0.12, 0.12], [-1.62, -1.6], [1.6, 1.62]]) q.rod('dark', [a, y, 0], [e, y, 0], R * 0.84, { g: G_DRUM() }); q.box('pconc', -1.6, -0.01, -0.2, 1.6, 0.16, 0.2, 0.02, { tint: q.t(30, 0.8) }); q.hits([[-1.71, 0.42, -0.53, 1.71, 0.94, 0.53], [-1.71, 0.27, -0.41, 1.71, 1.12, 0.41], [-1.72, 0, -0.21, 1.72, 1.24, 0.21]]); q.hits([[-1.47, 0, -0.5, -1.3, 0.49, 0.5], [-0.51, 0.16, -0.49, 0.48, 0.45, 0.49], [1.25, 0, -0.55, 1.44, 0.31, 0.55]], 'wood'); },
    low(q, a0, a1, b0, b1) { concrete(q, a0, a1, b0, b1, [[a0, a1, LOW]]); const s = 0.09; for (const f of [-1, 1]) for (let a = a0 + 0.12; a < a1 - 0.3; a += 0.44) q.hexa('ppaint', [[a, 1.0, (f > 0 ? b1 : b0) + f * 0.003], [a + 0.2, 1.0, (f > 0 ? b1 : b0) + f * 0.003], [a + s, 1.18, (f > 0 ? b1 : b0) + f * 0.003], [a + 0.2 + s, 1.18, (f > 0 ? b1 : b0) + f * 0.003], [a, 1.0, (f > 0 ? b1 : b0)], [a + 0.2, 1.0, (f > 0 ? b1 : b0)], [a + s, 1.18, (f > 0 ? b1 : b0)], [a + 0.2 + s, 1.18, (f > 0 ? b1 : b0)]], 0, { tint: [0.62, 0.5, 0.16], n: 0, chip: 0 }); },
    // (a pump and its motor on one bed)
    U(q) { const P = [0.44, 0.52, 0.5], I = (k, v) => ({ tint: q.t(k, v || 0.85, P), chip: 0.04, n: 0.002 }); q.box('pconc', -1.16, -0.01, -0.62, 1.16, 0.34, 0.62, 0.03, { tint: q.t(1, 0.9), chip: 0.4 }); q.box('prust', -1.02, 0.34, -0.48, 1.02, 0.42, 0.48, 0.005, { tint: [0.9, 0.85, 0.8], chip: 0 }); q.rod('ppaint', [-0.98, 0.84, 0], [-0.02, 0.84, 0], 0.38, { g: G_DRUM(), one: false, tint: q.t(3, 0.85, P) }); for (let i = 0; i < 18; i++) { const t = i / 18 * 2 * PI; q.beam('ppaint', [-0.9, 0.84 + Math.sin(t) * 0.39, Math.cos(t) * 0.39], [-0.12, 0.84 + Math.sin(t) * 0.39, Math.cos(t) * 0.39], 0.02, 0.05, { tint: q.t(i, 0.8, P), chip: 0 }); } q.rod('pcast', [-1.06, 0.84, 0], [-0.96, 0.84, 0], 0.36, { g: G_DRUM(), tint: [0.8, 0.8, 0.8] }); q.box('ppaint', -0.72, 0.42, -0.34, -0.24, 0.6, 0.34, 0.01, I(5)); q.box('ppaint', -0.66, 1.1, -0.16, -0.3, LOW, 0.16, 0.01, I(6, 1)); q.rod('pcast', [-0.04, 0.84, 0], [0.3, 0.84, 0], 0.075, { g: G_CYL(), tint: [0.8, 0.75, 0.7] }); q.rod('pcast', [0.1, 0.84, 0], [0.2, 0.84, 0], 0.17, { g: G_CYL(), tint: [0.7, 0.66, 0.6] }); q.rod('pcast', [0.34, 0.8, 0], [0.74, 0.8, 0], 0.4, { g: G_DRUM(), one: false, tint: q.t(8, 0.9, [0.9, 0.86, 0.8]) }); q.rod('pcast', [0.74, 0.8, 0], [1.08, 0.8, 0], 0.2, { g: G_DRUM(), one: false, tint: q.t(9, 0.85, [0.9, 0.86, 0.8]) }); q.rod('pcast', [1.04, 0.8, 0], [1.12, 0.8, 0], 0.29, { g: G_DRUM(), one: false, tint: q.t(10, 0.8, [0.9, 0.86, 0.8]) }); q.rod('pcast', [0.54, 0.95, -0.24], [0.54, LOW, -0.24], 0.15, { g: G_CYL(), one: false, tint: q.t(11, 0.85, [0.9, 0.86, 0.8]) }); q.rod('pcast', [0.54, LOW - 0.07, -0.24], [0.54, LOW, -0.24], 0.23, { g: G_DRUM(), one: false, tint: q.t(12, 0.8, [0.9, 0.86, 0.8]) }); q.box('pcast', 0.36, 0.42, -0.3, 0.72, 0.56, 0.3, 0.01, { tint: [0.75, 0.72, 0.68], chip: 0 }); q.hits([[-1.13, 0, -0.59, 1.13, 0.33, 0.59]]); q.hits([[-1.03, 0.33, -0.49, 1.03, 0.44, 0.49], [-1.04, 0.47, -0.15, 0.01, 1.21, 0.15], [-1.04, 0.52, -0.31, -0.05, 1.14, 0.31], [-1.08, 0.69, -0.36, 0.01, 0.98, 0.36], [-0.54, 1.1, -0.16, -0.3, 1.24, 0.16], [0.07, 0.7, -0.14, 0.23, 0.98, 0.14], [0.32, 0.42, -0.18, 0.77, 1.18, 0.18], [0.31, 0.41, -0.29, 0.75, 1.12, 0.29], [0.34, 0.6, -0.37, 0.76, 1.02, 0.37], [0.88, 0.62, -0.23, 1.15, 1.03, 0.23], [0.36, 1.13, -0.44, 0.74, 1.24, -0.04]], 'metal'); },
  });

  // ---------------- the library: a short stack still up, one come down at one end, a reader's desk, crates of books
  // (the field's own hand, js/field_library.js: a face to build on, in the piece's own frame)
  function lbHand(q) {
    if (q.lb) return q.lb; const L = G.Library, M = q.M, y0 = q.y0; L.mats(M.w || G.world);
    const B = { _grp: (k) => M.g[k] || (M.g[k] = { p: [], n: [], u: [], c: [], i: [] }), geo: (k, g, m, o) => M.geo(k, g, m, Object.assign({ gy: y0 - 9 }, o)) }, at = (a, y, b) => [q.X(a, b), y0 + y, q.Z(a, b)], dir = (a, b) => [q.X(a, b) - q.X(0, 0), 0, q.Z(a, b) - q.Z(0, 0)];
    // along a at b = e looking f (ax 'a'), or along b at a = e ('b'), from s0
    const face = (ax, e, f, s0) => (ax === 'a' ? { P: (u, y, d) => at(s0 + u, y, e + f * d), n: dir(0, f), t: dir(1, 0) } : { P: (u, y, d) => at(e + f * d, y, s0 + u), n: dir(f, 0), t: dir(0, 1) });
    return (q.lb = { L, B, face });
  }
  // a case from a0 to a1, w each way of its middle, up to h
  function lbCase(q, a0, a1, w, h, k) {
    const { L, B, face } = lbHand(q), O = { key: q.s * 0.37 + (k || 0), dep: w - 0.03, plinth: 0.16, cap: 0.14, flat: 1 };
    for (const f of [-1, 1]) L.caseFront(B, face('a', f * w, f, a0), a1 - a0, 0, h, Object.assign({}, O, { key: O.key + f }));
    for (const [e, f] of [[a0, -1], [a1, 1]]) { const F = face('b', e, f, -w); L.bx(B, F, 'lbWood', 0, 0, -0.04, w * 2, h, 0, [0.92, 0.92, 0.92], true); L.bx(B, F, 'lbWood', 0.1, 0.24, 0, w * 2 - 0.1, h - 0.24, 0.02, [1.08, 1.05, 1], true); }
    L.bx(B, face('a', 0, 1, a0), 'lbWood', 0, h - 0.02, -w, a1 - a0, h, w, [0.85, 0.84, 0.82], false, 'u'); q.hit(a0, 0, -w, a1, h, w, 'wood');
  }
  field('library', {
    st: { mk: 'lbWood', tr: 'lbWood' }, arm: 0.42, edge: 0.6,
    run(q, a0, a1, b0, b1, S) { S.forEach((s, i) => lbCase(q, Math.max(a0, s[0]), Math.min(a1, s[1]), (b1 - b0) / 2, s[2], i * 3)); },
    low(q, a0, a1, b0, b1) { lbCase(q, a0, a1, (b1 - b0) / 2, LOW, 11); },
    P(q) { const { L, B, face } = lbHand(q), w = 0.6, H = 3.6; for (const [ax, e, f] of [['a', w, 1], ['a', -w, -1], ['b', w, 1], ['b', -w, -1]]) { const F = face(ax, e, f, -w); L.caseFront(B, { P: (u, y, d) => F.P(u + 0.08, y, d), n: F.n, t: F.t }, w * 2 - 0.16, 0, H, { key: q.s + e * 3 + (ax === 'a' ? 1 : 2), dep: 0.4, plinth: 0.16, cap: 0.2 }); for (const u of [0, w * 2 - 0.08]) L.bx(B, F, 'lbWood', u, 0, -0.08, u + 0.08, H, 0, [0.95, 0.94, 0.92], true); } L.bx(B, face('a', 0, 1, -w), 'lbWood', 0, H - 0.02, -w, w * 2, H, w, [0.85, 0.84, 0.82], false, 'u'); q.hit(-w, 0, -w, w, H, w, 'wood'); },
    W(q) { lbCase(q, -2.2, 2.2, 0.42, H3, 5); },
    B(q) { fall(q, -2.6, 2.6, 2.6).forEach((s, i) => lbCase(q, s[0], s[1], 0.42, s[2], 20 + i)); },
    L(q) { lbCase(q, -1.75, 1.75, 0.42, LOW, 7); },
    U(q) { lbCase(q, -1.1, 1.1, 0.8, LOW, 9); },
    M(q) { for (const t of [0, 2]) lbCase(q.sub(0, 0, t, 4), 0.5, 2.75, 0.42, LOW, 3); lbCase(q, -0.5, 0.5, 0.48, 2.1, 1); },
    C(q) { this.P(q.sub(0, 0, 0, 5)); for (const t of [0, 2]) { const h = q.sub(0, 0, t, 9), w = this.arm; this.run(h, -3.65, -this.edge, -w, w, [[-3.65, -2.95, 1.75], [-2.95, -2.05, 2.5], [-2.05, -this.edge, 2.85]]); lbCase(h.sub(-3.65 + w, w + (2.85 - w) / 2, 1, 3), -(2.85 - w) / 2, (2.85 - w) / 2, w, LOW, 2); } },
  });

  // ---------------- the backrooms: stretches of the partitions, papered and skirted, one torn open to its plasterboard and studs; a square
  // column; walls to the breast; cartons piled up. Drawn with the field's own hand (field_backroom.js, BR.T), for its light lies in the
  // colours of what is drawn: a stone of the mason's own would stand there unlit
  const BR = () => G.Backroom.T, GYP = [0.98, 0.95, 0.88];
  // the brush as that hand holds it: B its groups, at(a, y, b) a place, lit and lay the light on a papered face and on what looks up
  function papered(q) {
    if (q.pp) return q.pp;
    const T = BR(), M = q.M, w = M.w || G.world, r = q.r, y0 = q.y0, B = { _grp: (k) => M.g[k] || (M.g[k] = { p: [], n: [], u: [], c: [], i: [] }), geo: (k, g, m, o) => M.geo(k, g, m, Object.assign({ gy: y0 - 9 }, o)) };
    const at = (a, y, b) => [q.X(a, b), y0 + y, q.Z(a, b)], dir = (na, nb) => [q.X(na, nb) - q.X(0, 0), 0, q.Z(na, nb) - q.Z(0, 0)];
    const lit = (a, y, b, na, nb) => { const d = dir(na, nb); return T.lightOn(w, q.X(a, b), y0 + y, q.Z(a, b), d[0], d[2]); }, lay = (a, b, k) => T.lightAt(w, q.X(a, b), q.Z(a, b)).map((v) => v * (k ?? 1));
    const m = (a, y, b, ry, rx, rz) => T.MM(q.X(a, b), y0 + y, q.Z(a, b), rx || 0, -r * PI / 2 + (ry || 0), rz || 0);
    return (q.pp = { T, B, at, dir, lit, lay, m, box: (mk, a0, ya, b0, a1, yb, b1, o) => T.bxm(B, m(0, 0, 0), mk, a0, ya, b0, a1, yb, b1, Object.assign({ g: 0 }, o)) });
  }
  // a face standing from L to R (each [a, b], as seen from in front of it) and from ya up to yb(t), t its way along: papered, or of mk
  function sheet(q, L, R, ya, yb, o) {
    o = o || {}; const p = papered(q), l = Math.hypot(R[0] - L[0], R[1] - L[1]) || 1, ra = (R[0] - L[0]) / l, rb = (R[1] - L[1]) / l, N = [-rb, ra], S = [];
    const top = typeof yb === 'function' ? yb : () => yb, mk = o.mk || 'brWall', uv = o.uv || G.Backroom.PAPER, step = o.step || 0.75, nc = Math.max(1, Math.round(l / step)), H = Math.max(top(0), top(1)) - ya, nr = Math.max(1, Math.round(H / 0.65)), n = p.dir(N[0], N[1]), G0 = p.B._grp(mk), k = o.k ?? 1, u0 = (o.u0 ?? 0) + L[0] * ra + L[1] * rb;
    const pt = (i, j) => { const t = i / nc, a = lerp(L[0], R[0], t), b = lerp(L[1], R[1], t), y = lerp(ya, top(t), j / nr), c = p.lit(a, y, b, N[0], N[1]); return { p: p.at(a, y, b), u: [(u0 + t * l) / uv, y / uv], c: [c[0] * k * (o.c ? o.c[0] : 1), c[1] * k * (o.c ? o.c[1] : 1), c[2] * k * (o.c ? o.c[2] : 1)] }; };
    for (let i = 0; i <= nc; i++) { S.push([]); for (let j = 0; j <= nr; j++) S[i].push(pt(i, j)); }
    for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) { const Q = [S[i][j], S[i + 1][j], S[i + 1][j + 1], S[i][j + 1]]; p.T.quad(G0, Q.map((v) => v.p), n, Q.map((v) => v.u), Q.map((v) => v.c)); }
  }
  // the skirting along that same line, and a strip of it under a top at y
  function skirt(q, L, R, ya, yb, out, o) {
    const p = papered(q), l = Math.hypot(R[0] - L[0], R[1] - L[1]), along = Math.abs(R[0] - L[0]) > Math.abs(R[1] - L[1]), n = Math.max(1, Math.round(l / 1.1)), f = along ? Math.sign(R[0] - L[0]) : -Math.sign(R[1] - L[1]), e = o && o.turn ? out : 0;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, a0 = lerp(L[0], R[0], t0), a1 = lerp(L[0], R[0], t1), b0 = lerp(L[1], R[1], t0), b1 = lerp(L[1], R[1], t1), c = p.lit((a0 + a1) / 2, (ya + yb) / 2, (b0 + b1) / 2, along ? 0 : f, along ? f : 0).map((v) => v * 0.95);
      const x0 = i === 0 ? e : 0, x1 = i === n - 1 ? e : 0, s = along ? Math.sign(R[0] - L[0]) : Math.sign(R[1] - L[1]);
      if (along) p.box('brTrim', Math.min(a0 - x0 * s, a1 + x1 * s), ya, Math.min(L[1], L[1] + f * out), Math.max(a0 - x0 * s, a1 + x1 * s), yb, Math.max(L[1], L[1] + f * out), { uv: 2, tint: c });
      else p.box('brTrim', Math.min(L[0], L[0] + f * out), ya, Math.min(b0 - x0 * s, b1 + x1 * s), Math.max(L[0], L[0] + f * out), yb, Math.max(b0 - x0 * s, b1 + x1 * s), { uv: 2, tint: c });
    }
  }
  // a cap laid over a wall that ends in the air
  function cap(q, a0, a1, b0, b1, y, th, over) { const p = papered(q), n = Math.max(1, Math.round((a1 - a0) / 1.2)); for (let i = 0; i < n; i++) { const x0 = i ? lerp(a0, a1, i / n) : a0 - over, x1 = i < n - 1 ? lerp(a0, a1, (i + 1) / n) : a1 + over; p.box('brTrim', x0, y - th, b0 - over, x1, y, b1 + over, { uv: 2, tint: p.lay((x0 + x1) / 2, (b0 + b1) / 2, 0.92) }); } }
  // a socket let into a wall's face
  function socket(q, a, b, f) { const p = papered(q), c = p.lit(a, 0.35, b, 0, f), t = (k) => c.map((v, i) => v * k * [1, 0.97, 0.86][i]), s = (z0, z1) => [Math.min(b + f * z0, b + f * z1), Math.max(b + f * z0, b + f * z1)], d = s(0, 0.007), e = s(0.007, 0.0085); p.box('brPlas', a - 0.036, 0.29, d[0], a + 0.036, 0.41, d[1], { tint: t(0.8) }); for (const y of [0.32, 0.37]) for (const x of [-0.008, 0.008]) p.box('brDark', a + x - 0.0018, y, e[0], a + x + 0.0018, y + 0.012, e[1], {}); }
  // broken plasterboard on the floor: a flat piece, its paper still on one side of it or its white back up
  function scraps(q, a0, a1, b0, b1, n) {
    const p = papered(q);
    for (let i = 0; i < n; i++) {
      const h = (k) => q.h(i * 9 + 900 + k), a = lerp(a0, a1, h(0)), b = lerp(b0, b1, h(1)), s = 0.09 + 0.3 * h(2) * h(2), d = s * (0.5 + 0.4 * h(3)), M4 = p.m(a, 0.004 + 0.006 * (i % 3), b, h(4) * 6.28, (h(5) - 0.5) * 0.1, (h(6) - 0.5) * 0.12), up = h(7) < 0.55, c = p.lay(a, b, 0.62 + 0.2 * h(8));
      p.T.bxm(p.B, M4, 'brPlain', -s, 0, -d, s * 0.8, 0.013, d * 0.9, { uv: 2, g: 0, tint: c.map((v, k) => v * GYP[k]) }); if (up) p.T.bxm(p.B, M4, 'brWall', -s, 0.013, -d, s * 0.8, 0.0145, d * 0.9, { uv: G.Backroom.PAPER, g: 0, tint: c.map((v) => v * 1.1), uo: h(3) });
    }
  }
  field('backroom', {
    st: { mk: 'brPlain', tr: 'brTrim' }, arm: 0.2, edge: 0.6,
    // a partition in steps. o.ends: how it ends either way ('p' papered round, 'x' broken, '-' nothing: it runs into something); o.whole: its top
    // is finished with a cap. A broken one: the two boards, dark between them, the studs standing out of it
    run(q, a0, a1, b0, b1, S, o) {
      o = o || {}; const p = papered(q), E = o.ends || ['x', '-'], TR = G.Backroom.SKIRT, bd = 0.03, whole = !!o.whole, step = 0.22;
      S = S.map((s) => [Math.max(a0, s[0]), Math.min(a1, s[1]), s[2]]).filter((s) => s[1] - s[0] > 0.04);
      const jag = (s, i) => (a) => { if (whole) return s[2] - 0.05; const u = a / step + 40, k = Math.floor(u), f = u - k, v = (n) => q.h(n * 7 + 300 + i * 31); return s[2] - 0.012 - 0.085 * lerp(v(k), v(k + 1), f); };
      S.forEach((s, i) => {
        const J = jag(s, i), at = (t) => J(lerp(s[0], s[1], t)), back = (t) => J(lerp(s[1], s[0], t)), w = whole ? 0.75 : step;
        sheet(q, [s[0], b1], [s[1], b1], 0, at, { step: w }); sheet(q, [s[1], b0], [s[0], b0], 0, back, { step: w, u0: 0.31 });
        q.hit(s[0], 0, b0, s[1], whole ? s[2] : s[2] - 0.05, b1, 'wood');
        if (whole) return;
        // (the broken top: the edges of the boards, and down between them into the dark)
        const n = Math.max(1, Math.round((s[1] - s[0]) / step)), GP = p.B._grp('brPlain'), GD = p.B._grp('brDark'), up = [0, 1, 0], uv = (a, b) => [a / 2, b / 2];
        for (let k = 0; k < n; k++) {
          const x0 = lerp(s[0], s[1], k / n), x1 = lerp(s[0], s[1], (k + 1) / n), y = J(x0), z = J(x1), c = p.lay((x0 + x1) / 2, (b0 + b1) / 2, 0.9).map((v, j) => v * GYP[j]), dk = c.map((v) => v * 0.34);
          for (const [e0, e1] of [[b0, b0 + bd], [b1 - bd, b1]]) p.T.quad(GP, [p.at(x0, y, e0), p.at(x1, z, e0), p.at(x1, z, e1), p.at(x0, y, e1)], up, [uv(x0, e0), uv(x1, e0), uv(x1, e1), uv(x0, e1)], c);
          for (const [e, f] of [[b0 + bd, 1], [b1 - bd, -1]]) p.T.quad(GP, [p.at(x0, y - 0.22, e), p.at(x1, z - 0.22, e), p.at(x1, z, e), p.at(x0, y, e)], p.dir(0, f), [uv(x0, 0), uv(x1, 0), uv(x1, 0.22), uv(x0, 0.22)], [dk.map((v) => v * 0.3), dk.map((v) => v * 0.3), dk, dk]);
          const d0 = k ? x0 : x0 + 0.04, d1 = k < n - 1 ? x1 : x1 - 0.04; if (d1 > d0) p.T.quad(GD, [p.at(d0, y - 0.2, b0 + bd), p.at(d1, z - 0.2, b0 + bd), p.at(d1, z - 0.2, b1 - bd), p.at(d0, y - 0.2, b1 - bd)], up, [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1]);
        }
        // (the studs: channels of thin steel, torn off a little over the boards)
        for (let a = Math.ceil((s[0] + 0.08) / 0.45) * 0.45; a < s[1] - 0.06; a += 0.45) for (const f of [-1, 1]) {
          const e = f > 0 ? b1 - bd : b0 + bd, g = e - f * 0.075, h = J(a) + 0.02 + 0.2 * q.h(Math.round(a * 20) + 500 + f), y = J(a) - 0.21, c = p.lay(a, 0, 0.75), bar = (x0, z0, x1, z1, yb, k) => p.box('brSteel', x0, y, Math.min(z0, z1), x1, yb, Math.max(z0, z1), { uv: 2, tint: c.map((v) => v * k) });
          bar(a - 0.022, e, a + 0.022, e - f * 0.003, h, 1); bar(a - 0.022, g, a + 0.022, g + f * 0.003, h - 0.05 * q.h(Math.round(a * 20) + 540 + f), 1); bar(a - 0.022, e - f * 0.003, a - 0.019, g + f * 0.003, h - 0.02, 0.8);
        }
      });
      // where one step stands over the next, and at its two ends
      const gap = (a, f, ya, yb) => {
        if (yb - ya < 0.05) return; const L = f > 0 ? b1 : b0, R = f > 0 ? b0 : b1, s = f > 0 ? 1 : -1;
        for (const [u, v] of [[L, L - s * bd], [R + s * bd, R]]) sheet(q, [a, u], [a, v], ya, yb, { mk: 'brPlain', uv: 2, c: GYP });
        const x = a - f * 0.035, c = p.lit(a, (ya + yb) / 2, (b0 + b1) / 2, f, 0).map((v) => v * 0.8); p.box('brSteel', Math.min(x, x + f * 0.004), ya, b0 + bd, Math.max(x, x + f * 0.004), yb, b1 - bd, { uv: 2, tint: c });
        const lo = Math.min(a, a - f * 0.035), hi = Math.max(a, a - f * 0.035); for (const e of [b0 + bd, b1 - bd]) sheet(q, [e > 0 ? hi : lo, e], [e > 0 ? lo : hi, e], ya, yb, { mk: 'brPlain', uv: 2, c: GYP, k: 0.5 });
      };
      for (let i = 0; i < S.length - 1; i++) { const h = jag(S[i], i)(S[i][1]), g = jag(S[i + 1], i + 1)(S[i + 1][0]); if (h > g) gap(S[i][1], 1, g - 0.2, h); else gap(S[i + 1][0], -1, h - 0.2, g); }
      const F = S[0], Z = S[S.length - 1], hF = jag(F, 0)(F[0]), hZ = jag(Z, S.length - 1)(Z[1]);
      if (E[0] === 'p') sheet(q, [F[0], b0], [F[0], b1], 0, hF, { u0: 0.5 }); else if (E[0] === 'x') gap(F[0], -1, 0, hF);
      if (E[1] === 'p') sheet(q, [Z[1], b1], [Z[1], b0], 0, hZ, { u0: 0.5 }); else if (E[1] === 'x') gap(Z[1], 1, 0, hZ);
      // the skirting (off a step or two of a broken one), the cap
      S.forEach((s, i) => { if (!whole && s[2] < 0.6 && q.h(i + 620) < 0.6) return; skirt(q, [s[0], b1], [s[1], b1], 0, TR, 0.018); skirt(q, [s[1], b0], [s[0], b0], 0, TR, 0.018); });
      if (E[0] === 'p') skirt(q, [F[0], b0], [F[0], b1], 0, TR, 0.018, { turn: 1 }); if (E[1] === 'p') skirt(q, [Z[1], b1], [Z[1], b0], 0, TR, 0.018, { turn: 1 });
      if (whole) cap(q, S[0][0], Z[1], b0, b1, S[0][2], 0.05, 0.014);
    },
    low(q, a0, a1, b0, b1) { this.run(q, a0, a1, b0, b1, [[a0, a1, LOW]], { whole: 1, ends: ['p', 'p'] }); },
    // (a square column, as those of the rooms: a deep skirting, a band about its head)
    P(q) {
      const p = papered(q), h = 0.6, H = 3.6, C = [[-h, h], [h, h], [h, -h], [-h, -h]];
      for (let i = 0; i < 4; i++) { const L = C[i], R = C[(i + 1) % 4]; sheet(q, L, R, 0, H, { step: 0.6, u0: i * 0.4 }); skirt(q, L, R, 0, 0.22, 0.03, { turn: 1 }); skirt(q, L, R, H - 0.16, H, 0.02, { turn: 1 }); }
      p.box('brPlain', -h, H - 0.02, -h, h, H - 0.002, h, { uv: 2, tint: p.lay(0, 0, 0.8) }); q.hit(-h, 0, -h, h, H, h, 'wood');
    },
    // (now and then flattened cartons stood against it)
    W(q) {
      this.run(q, -2.2, 2.2, -0.2, 0.2, [[-2.2, 2.2, H3]], { whole: 1, ends: ['p', 'p'] }); for (const f of [-1, 1]) socket(q, f * (0.5 + q.h(41 + f)), f * 0.2, f);
      if (q.h(44) < 0.55) { const p = papered(q), f = q.h(45) < 0.5 ? 1 : -1, a = (q.h(46) - 0.5) * 2; p.T.flats(p.B, p.m(a, 0, f * 0.2, f > 0 ? 0 : PI), p.lay(a, f * 0.45), q.h(47)); q.hit(a - 0.5, 0, f > 0 ? 0.2 : -0.43, a + 0.5, 0.8, f > 0 ? 0.43 : -0.2, 'wood'); }
    },
    B(q) { this.run(q, -2.6, 2.6, -0.2, 0.2, fall(q, -2.6, 2.6, 2.6), { ends: ['p', 'x'] }); scraps(q, -0.4, 2.85, -0.92, -0.24, 11); scraps(q.sub(0, 0, 0, 3), -0.4, 2.85, 0.24, 0.92, 11); },
    L(q) { this.low(q, -1.75, 1.75, -0.2, 0.2); socket(q, 0.9 * (q.h(41) < 0.5 ? 1 : -1), 0.2, 1); },
    // (cartons, two deep and two high, taped or left open)
    U(q) {
      const p = papered(q), put = (a, y, b, w, h, d, k) => { const c = p.lay(a, b, 0.92); p.T.carton(p.B, p.m(a, y, b, (q.h(k + 80) - 0.5) * 0.05), w, h, d, c, { k: q.h(k + 90), open: y > 0.3 && q.h(k + 95) < 0.22 }); q.hit(a - w / 2, y, b - d / 2, a + w / 2, y + h, b + d / 2, 'wood'); }, v = q.h(70) < 0.5 ? 1 : -1;
      for (const [i, a, w] of [[0, -0.79, 0.76], [1, 0, 0.78], [2, 0.79, 0.76]]) for (const f of [-1, 1]) put(a, 0, f * 0.335 + 0.02 * (q.h(i * 2 + f + 60) - 0.5), w, 0.62, 0.64, i * 2 + (f > 0 ? 1 : 0));
      for (const [i, a, w] of [[0, -0.6 * v, 1.12], [1, 0.57 * v, 1.14]]) for (const f of [-1, 1]) if (i === 0 || f === v) put(a, 0.62, f * 0.32, w, 0.6, 0.6, 10 + i * 2 + (f > 0 ? 1 : 0)); put(0.57 * v, 0.62, -0.32 * v, 0.7, 0.36, 0.52, 20);
    },
    C(q) {
      this.P(q.sub(0, 0, 0, 5), 1);
      for (const t of [0, 2]) { const h = q.sub(0, 0, t, 9), w = this.arm; this.run(h, -3.65, -this.edge, -w, w, [[-3.65, -2.95, 1.75], [-2.95, -2.05, 2.5], [-2.05, -this.edge, 2.85]], { ends: ['x', '-'] }); this.low(h.sub(-3.65 + w, w + (2.85 - w) / 2, 1, 3), -(2.85 - w) / 2, (2.85 - w) / 2, -w, w); scraps(h, -3.3, -0.9, 0.35, 1.7, 12); }
    },
    M(q) { const w = this.arm; for (const t of [0, 2]) this.low(q.sub(0, 0, t, 4), 0.5, 2.75, -w, w); this.run(q, -0.5, 0.5, -w - 0.06, w + 0.06, [[-0.5, 0.5, 2.1]], { whole: 1, ends: ['p', 'p'] }); },
  });

  // ---------------- the fighting pit: thin brick under a course of travertine, a drum of a column still up, heaps of sand against them
  field('fightpit', {
    st: { mk: 'fpBrick', tr: 'fpStone', ch: 0.42, L: [0.6, 1.1], v: 1 },
    P(q, mid) { pier(q, { s: 1.2, h: 3.4 + 0.3 * q.h(3), mk: 'fpBrick', v: 1, ch: 0.42, out: 0, cap: mid }); for (const y of [1.15, 2.4]) q.sq('fpStone', 0, 0, 0.625, y, 0.625, y + 0.16, 0.01, { tint: q.t(y * 10 | 0, 1), chip: 0 }); if (!mid) litter(q, -1.1, 1.1, -1.1, 1.1, 5, { mk: 'fpBrick' }); },
    W(q) { const th = 0.22, top = this.run(q, -2.2, 2.2, -0.42, 0.42, [[-2.2, 2.2, H3 - th]]); void top; capping(q, -2.2, 2.2, H3 - th, -0.42, 0.42, th, { mk: 'fpStone', over: 0.06 }); },
    B(q) { this.run(q, -2.6, 2.6, -0.44, 0.44, fall(q, -2.6, 2.6, 2.6)); litter(q, 0.2, 2.9, -0.95, 0.95, 12, { mk: 'fpBrick', s: 1.1 }); },
  });
  // ---------------- the blizzard peak: walls of dry stone with snow along their heads, blocks cut from hard snow, a pillar and a stub of
  // ice. Drawn with the field's own hand (field_snowpeak.js, G.Snowpeak.T): its light lies in the colours of what is drawn
  function snowpeak(q) {
    if (q.sp) return q.sp;
    const T = G.Backroom.T, M = q.M, w = M.w || G.world, y0 = q.y0, B = { _grp: (k) => M.g[k] || (M.g[k] = { p: [], n: [], u: [], c: [], i: [] }), geo: (k, g, m, o) => M.geo(k, g, m, Object.assign({ gy: y0 - 9 }, o)) }, m = T.MM(q.X(0, 0), y0, q.Z(0, 0), 0, -q.r * PI / 2, 0);
    const lit = (a, y, b) => (w && w._sp ? w._sp.light(q.X(a, b), y0 + y, q.Z(a, b)) : [0.98, 0.98, 1]);
    const box = (mk, a0, ya, b0, a1, yb, b1, c, o) => { const n = Math.max(1, Math.round((a1 - a0) / 1.2)); for (let i = 0; i < n; i++) { const u0 = lerp(a0, a1, i / n), u1 = lerp(a0, a1, (i + 1) / n), L = lit((u0 + u1) / 2, (ya + yb) / 2, (b0 + b1) / 2); T.bxm(B, m, mk, u0, ya, b0, u1, yb, b1, { uv: (o && o.uv) || 2.4, g: 0, tint: c.map((v, k) => v * L[k]), uo: (o && o.uo) || 0 }); } };
    // a pillar of ice, seven or so sides, a cap of snow
    const ice = (a, b, r, h, k, N) => {
      const x = q.X(a, b), z = q.Z(a, b), ys = [0, 0.35, 1, 2, h].filter((v, i, L) => i === L.length - 1 || v < h - 0.2), ph = q.h(k) * 6, L0 = lit(a, 1, b), R = (an, y) => r * (0.985 + 0.018 * Math.cos(an * 7 + ph)) * (1 + 0.03 * Math.exp(-y / 0.4)), g = B._grp('spIce'), at = g.p.length / 3;
      for (let j = 0; j < ys.length; j++) for (let i = 0; i <= N; i++) { const an = (i % N) / N * 2 * PI, e = R(an, ys[j]), t = 0.72 + 0.4 * Math.min(1, ys[j] / h); g.p.push(x + Math.cos(an) * e, y0 + ys[j], z + Math.sin(an) * e); g.n.push(Math.cos(an), 0, Math.sin(an)); g.u.push(i / N * Math.max(1, Math.round(r * 2.1)) + ph, ys[j] / 3); g.c.push(t * 0.95 * L0[0], t * 1.02 * L0[1], t * 1.08 * L0[2]); }
      for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < N; i++) { const p = at + j * (N + 1) + i; g.i.push(p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2); }
      const t = B._grp('spSnow'), o = t.p.length / 3; t.p.push(x, y0 + h, z); t.n.push(0, 1, 0); t.u.push(0, 0); t.c.push(...L0); for (let i = 0; i <= N; i++) { const an = (i % N) / N * 2 * PI, e = R(an, h) + 0.004; t.p.push(x + Math.cos(an) * e, y0 + h, z + Math.sin(an) * e); t.n.push(0, 1, 0); t.u.push(Math.cos(an) * e / 5, Math.sin(an) * e / 5); t.c.push(...L0); if (i < N) t.i.push(o, o + i + 2, o + i + 1); }
    };
    const round = (a, b, r, h) => { for (const [u, v] of [[0.98, 0.26], [0.89, 0.5], [0.71, 0.71], [0.5, 0.89], [0.26, 0.98]]) q.hit(a - r * u, 0, b - r * v, a + r * u, h, b + r * v, 'stone'); };
    return (q.sp = { box, ice, round });
  }
  field('snowpeak', {
    st: { mk: 'spWall', tr: 'spSnow' }, arm: 0.36, edge: 0.56,
    run(q, a0, a1, b0, b1, S) { const p = snowpeak(q); S.forEach((s, i) => { const u0 = Math.max(a0, s[0]), u1 = Math.min(a1, s[1]); if (u1 - u0 < 0.04) return; p.box('spWall', u0, 0, b0 + 0.01, u1, s[2] - 0.08, b1 - 0.01, [1, 1, 1.02], { uo: q.h(i + 20) }); p.box('spSnow', u0 - 0.004, s[2] - 0.085, b0, u1 + 0.004, s[2], b1, [1, 1, 1], { uv: 5 }); q.hit(u0, 0, b0, u1, s[2], b1, 'stone'); }); },
    // blocks of hard snow in two courses
    low(q, a0, a1, b0, b1) { const p = snowpeak(q), n = Math.max(2, Math.round((a1 - a0) / 0.8)), h = LOW / 2; for (let r = 0; r < 2; r++) for (let i = 0; i < n + r; i++) { const u0 = Math.max(a0, a0 + (a1 - a0) * (i - r * 0.5) / n), u1 = Math.min(a1, a0 + (a1 - a0) * (i + 1 - r * 0.5) / n), k = 0.9 + 0.12 * q.h(i + r * 9 + 50), d = 0.012 * q.h(i + r * 5 + 70); p.box('spSnow', u0 + 0.012, r * h + 0.004, b0 + d, u1 - 0.012, (r + 1) * h - (r ? 0 : 0.012), b1 - d, [k * 0.95, k * 0.98, k * 1.02], { uv: 3, uo: q.h(i + 80) }); } p.box('spIce', a0 + 0.03, 0, b0 + 0.05, a1 - 0.03, LOW - 0.03, b1 - 0.05, [0.8, 0.9, 1], { uv: 3 }); q.hit(a0, 0, b0, a1, LOW, b1, 'stone'); },
    P(q) { const p = snowpeak(q), r = 0.74, H = 3.3; p.ice(0, 0, r, H, 7, 28); p.round(0, 0, r, H); },
    W(q) { this.run(q, -2.2, 2.2, -0.38, 0.38, [[-2.2, 2.2, H3]]); },
    B(q) { this.run(q, -2.6, 2.6, -0.38, 0.38, [[-2.6, -1.0, 2.6], [-1.0, 0.9, 1.75], [0.9, 2.6, 0.95]]); },
    L(q) { this.low(q, -1.75, 1.75, -0.34, 0.34); },
    U(q) { const p = snowpeak(q), r = 0.86; p.ice(0, 0, r, LOW, 9, 28); p.round(0, 0, r, LOW); },
    C(q) { this.P(q.sub(0, 0, 0, 5)); for (const t of [0, 2]) { const h = q.sub(0, 0, t, 9), w = this.arm; this.run(h, -3.65, -0.7, -w, w, [[-3.65, -2.95, 1.8], [-2.95, -0.7, 2.6]]); this.low(h.sub(-3.65 + w, w + (2.85 - w) / 2, 1, 3), -(2.85 - w) / 2, (2.85 - w) / 2, -w, w); } },
    M(q) { const w = 0.34; for (const t of [0, 2]) this.low(q.sub(0, 0, t, 4), 0.5, 2.75, -w, w); const p = snowpeak(q); p.ice(0, 0, 0.56, 2.16, 6, 22); p.round(0, 0, 0.56, 2.16); },
  });

  // ---------------- the wood in the mist: trunks set close in a row, beams hewn square and laid on each other, a broken tree, a stump. Drawn
  // with the field's own hand (field_jukai.js, G.Jukai.T): its light lies in the colours of what is drawn
  function jukai(q) {
    if (q.jk) return q.jk;
    const J = G.Jukai.T, T = G.Backroom.T, M = q.M, w = M.w || G.world, y0 = q.y0, B = { _grp: (k) => M.g[k] || (M.g[k] = { p: [], n: [], u: [], c: [], i: [] }), geo: (k, g, m, o) => M.geo(k, g, m, Object.assign({ gy: y0 - 9 }, o)) }, m = T.MM(q.X(0, 0), y0, q.Z(0, 0), 0, -q.r * PI / 2, 0);
    const lit = (a, y, b) => (w && w._jk ? w._jk.light(q.X(a, b), y0 + y, q.Z(a, b)) : [0.9, 0.95, 0.9]);
    const box = (mk, a0, ya, b0, a1, yb, b1, c, o) => { const n = Math.max(1, Math.round((a1 - a0) / 1.2)); for (let i = 0; i < n; i++) { const u0 = lerp(a0, a1, i / n), u1 = lerp(a0, a1, (i + 1) / n), L = lit((u0 + u1) / 2, (ya + yb) / 2, (b0 + b1) / 2); T.bxm(B, m, mk, u0, ya, b0, u1, yb, b1, { uv: (o && o.uv) || 2, g: 0, tint: c.map((v, k) => v * L[k]), uo: (o && o.uo) || 0 }); } };
    // a trunk that stands: its bark with the ridges of its kind, its broken top the rings
    const pole = (a, b, r, h, k, N, c) => {
      const x = q.X(a, b), z = q.Z(a, b), ys = [0, 0.35, 1, 2, h].filter((v, i, L) => i === L.length - 1 || v < h - 0.2), ph = q.h(k) * 6, L0 = lit(a, 1, b), R = (an, y) => r * (1 + 0.014 * Math.sin(an * 3 + ph) + 0.01 * Math.sin(an * 7 + ph * 2)) * (1 + 0.03 * Math.exp(-y / 0.4)), g = B._grp('jkBark'), at = g.p.length / 3, rep = Math.max(1, Math.round(r * 2.1));
      for (let j = 0; j < ys.length; j++) for (let i = 0; i <= N; i++) { const an = (i % N) / N * 2 * PI, e = R(an, ys[j]), t = J.greened(c.map((v) => v * (0.62 + 0.38 * Math.min(1, ys[j] / 1.2))), Math.max(0, 0.8 - ys[j] * 0.3)); g.p.push(x + Math.cos(an) * e, y0 + ys[j], z + Math.sin(an) * e); g.n.push(Math.cos(an), 0, Math.sin(an)); g.u.push(i / N * rep + ph, ys[j] / 3); g.c.push(t[0] * L0[0], t[1] * L0[1], t[2] * L0[2]); }
      for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < N; i++) { const p = at + j * (N + 1) + i; g.i.push(p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2); }
      const t = B._grp('jkRing'), o = t.p.length / 3; t.p.push(x, y0 + h, z); t.n.push(0, 1, 0); t.u.push(0.5, 0.5); t.c.push(...L0); for (let i = 0; i <= N; i++) { const an = (i % N) / N * 2 * PI, e = R(an, h); t.p.push(x + Math.cos(an) * e, y0 + h, z + Math.sin(an) * e); t.n.push(0, 1, 0); t.u.push(0.5 + 0.44 * Math.cos(an), 0.5 + 0.44 * Math.sin(an)); t.c.push(...L0); if (i < N) t.i.push(o, o + i + 2, o + i + 1); }
    };
    const round = (a, b, r, h) => { for (const [u, v] of [[0.98, 0.26], [0.89, 0.5], [0.71, 0.71], [0.5, 0.89], [0.26, 0.98]]) q.hit(a - r * u, 0, b - r * v, a + r * u, h, b + r * v, 'wood'); };
    return (q.jk = { J, T, B, box, pole, round });
  }
  const HW = [0.8, 0.74, 0.66], BK = [[1, 0.97, 0.9], [0.9, 0.9, 0.86], [1.05, 0.98, 0.88]];
  field('jukai', {
    st: { mk: 'jkWood', tr: 'jkWood' }, arm: 0.36, edge: 0.56,
    // trunks side by side
    run(q, a0, a1, b0, b1, S) {
      const p = jukai(q), r0 = (b1 - b0) / 2, m = (b0 + b1) / 2; S = S.map((s) => [Math.max(a0, s[0]), Math.min(a1, s[1]), s[2]]).filter((s) => s[1] - s[0] > 0.04);
      S.forEach((s, i) => { const n = Math.max(1, Math.round((s[1] - s[0]) / (r0 * 1.9))), e = (s[1] - s[0]) / n; if (n > 1) q.hit(s[0] + 0.02, 0, m - r0 * 0.6, s[1] - 0.02, s[2] - 0.05, m + r0 * 0.6, 'wood'); for (let k = 0; k < n; k++) { const h = s[2] - 0.05 * q.h(i * 7 + k + 60), a = s[0] + (k + 0.5) * e, r = Math.max(r0 * 0.97, e / 2 * 0.99); p.pole(a, m, r, h, i * 5 + k + 20, 14, BK[Math.floor(q.h(k + i * 3 + 90) * 3)]); q.hit(a - r * 0.62, 0, m - r * 0.9, a + r * 0.62, h, m + r * 0.9, 'wood'); } });
    },
    // three beams on each other, moss along the topmost
    low(q, a0, a1, b0, b1) { const p = jukai(q), h = (LOW - 0.05) / 3; for (let k = 0; k < 3; k++) { const d = 0.03 * (k % 2); p.box('jkWood', a0 + d, k * h + 0.005, b0 + d, a1 - d, (k + 1) * h - 0.01, b1 - d, HW.map((v) => v * (0.72 + 0.14 * k + 0.12 * q.h(k + 40))), { uo: q.h(k + 44) }); } p.box('jkMoss', a0 - 0.01, LOW - 0.065, b0 - 0.01, a1 + 0.01, LOW, b1 + 0.01, [1, 1, 0.95]); q.hit(a0, 0, b0, a1, LOW, b1, 'wood'); },
    // a broken tree, a rope about it
    P(q) { const p = jukai(q), r = 0.74, H = 3.3; p.pole(0, 0, r, H, 7, 22, BK[0]); p.round(0, 0, r, H); const g = new THREE.TorusGeometry(r * 1.02 + 0.01, 0.055, 6, 24); q.geo('jkRope', g, [0, 1.95, 0], [1, 1, 1], [PI / 2, 0, 0], { tint: [1, 1.0, 0.86] }); },
    W(q) { this.run(q, -2.2, 2.2, -0.38, 0.38, [[-2.2, 2.2, H3]]); },
    B(q) { this.run(q, -2.6, 2.6, -0.38, 0.38, [[-2.6, -1.0, 2.6], [-1.0, 0.9, 1.75], [0.9, 2.6, 0.95]]); },
    L(q) { this.low(q, -1.75, 1.75, -0.34, 0.34); },
    U(q) { const p = jukai(q), r = 0.86; p.pole(0, 0, r, LOW, 9, 22, BK[2]); p.round(0, 0, r, LOW); },
    C(q) { this.P(q.sub(0, 0, 0, 5)); for (const t of [0, 2]) { const h = q.sub(0, 0, t, 9), w = this.arm; this.run(h, -3.65, -0.7, -w, w, [[-3.65, -2.95, 1.8], [-2.95, -0.7, 2.6]]); this.low(h.sub(-3.65 + w, w + (2.85 - w) / 2, 1, 3), -(2.85 - w) / 2, (2.85 - w) / 2, -w, w); } },
    M(q) { const w = 0.34; for (const t of [0, 2]) this.low(q.sub(0, 0, t, 4), 0.5, 2.75, -w, w); const p = jukai(q); p.pole(0, 0, 0.56, 2.16, 6, 18, BK[1]); p.round(0, 0, 0.56, 2.16); },
  });

  // ---------------- the glowing wood: stems of great mushrooms, their caps long gone, set side by side; a wall of the cave's own stones, moss on
  // its head, little ones that shine along its foot. Nothing here throws one up: no cap is among it (field_shroom.js, G.Shroom.T)
  function shroom(q) {
    if (q.sr) return q.sr;
    const J = G.Shroom.T, T = G.Backroom.T, M = q.M, w = M.w || G.world, y0 = q.y0, B = { _grp: (k) => M.g[k] || (M.g[k] = { p: [], n: [], u: [], c: [], i: [] }), geo: (k, g, m, o) => M.geo(k, g, m, Object.assign({ gy: y0 - 9 }, o)) }, m = T.MM(q.X(0, 0), y0, q.Z(0, 0), 0, -q.r * PI / 2, 0);
    const lit = (a, y, b) => (w && w._sr ? w._sr.light(q.X(a, b), y0 + y, q.Z(a, b)) : [0.9, 0.95, 1.1]);
    const box = (mk, a0, ya, b0, a1, yb, b1, c, o) => { const n = Math.max(1, Math.round((a1 - a0) / 1.2)); for (let i = 0; i < n; i++) { const u0 = lerp(a0, a1, i / n), u1 = lerp(a0, a1, (i + 1) / n), L = o && o.raw ? [1, 1, 1] : lit((u0 + u1) / 2, (ya + yb) / 2, (b0 + b1) / 2); T.bxm(B, m, mk, u0, ya, b0, u1, yb, b1, { uv: (o && o.uv) || 4, g: 0, tint: c.map((v, k) => v * L[k]) }); } };
    // a stem that stands, broken off at h: pale, dark at its foot, its broken top dark and rotten, a thin light along the break
    const pole = (a, b, r, h, k, N, c) => {
      const x = q.X(a, b), z = q.Z(a, b), ys = [0, 0.35, 1, 2, h].filter((v, i, L) => i === L.length - 1 || v < h - 0.2), ph = q.h(k) * 6, L0 = lit(a, 1, b), P0 = J.PAL[Math.floor(q.h(k + 2) * 3)].gill, R = (an, y) => r * (0.995 + 0.005 * Math.sin(an * 4 + ph) + 0.004 * Math.sin(an * 8 + ph * 2)), g = B._grp('srStem'), at = g.p.length / 3, rep = Math.max(1, Math.round(r * 3));
      for (let j = 0; j < ys.length; j++) for (let i = 0; i <= N; i++) { const an = (i % N) / N * 2 * PI, e = R(an, ys[j]), t = c.map((v) => v * (0.5 + 0.5 * Math.min(1, ys[j] / 1.2))); g.p.push(x + Math.cos(an) * e, y0 + ys[j], z + Math.sin(an) * e); g.n.push(Math.cos(an), 0, Math.sin(an)); g.u.push(i / N * rep + Math.floor(ph), ys[j] / 2); g.c.push(t[0] * L0[0], t[1] * L0[1], t[2] * L0[2]); }
      for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < N; i++) { const p = at + j * (N + 1) + i; g.i.push(p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2); }
      const t = B._grp('srMoss'), o = t.p.length / 3, d = L0.map((v) => v * 0.6), G0 = B._grp('srGlow'), e0 = G0.p.length / 3; t.p.push(x, y0 + h, z); t.n.push(0, 1, 0); t.u.push(x / 2, z / 2); t.c.push(...d); for (let i = 0; i <= N; i++) { const an = (i % N) / N * 2 * PI, e = R(an, h), cx = Math.cos(an), cz = Math.sin(an); t.p.push(x + cx * e, y0 + h, z + cz * e); t.n.push(0, 1, 0); t.u.push((x + cx * e) / 2, (z + cz * e) / 2); t.c.push(...d); if (i < N) t.i.push(o, o + i + 2, o + i + 1); for (const s of [0, 1]) { G0.p.push(x + cx * (e + 0.006), y0 + h - 0.05 + 0.05 * s, z + cz * (e + 0.006)); G0.n.push(cx, 0, cz); G0.u.push(0, 0); G0.c.push(P0[0] * 0.8, P0[1] * 0.8, P0[2] * 0.8); } if (i < N) { const p = e0 + i * 2; G0.i.push(p, p + 1, p + 2, p + 2, p + 1, p + 3); } }
    };
    const round = (a, b, r, h) => { for (const [u, v] of [[0.98, 0.26], [0.89, 0.5], [0.71, 0.71], [0.5, 0.89], [0.26, 0.98]]) q.hit(a - r * u, 0, b - r * v, a + r * u, h, b + r * v, 'wood'); };
    return (q.sr = { J, T, B, box, pole, round });
  }
  const SRC = [[1, 0.97, 1], [0.9, 0.88, 0.94], [1.06, 1, 1]];
  field('shroom', {
    st: { mk: 'srRock', tr: 'srMoss' }, arm: 0.36, edge: 0.56,
    run(q, a0, a1, b0, b1, S) {
      const p = shroom(q), r0 = (b1 - b0) / 2, m = (b0 + b1) / 2; S = S.map((s) => [Math.max(a0, s[0]), Math.min(a1, s[1]), s[2]]).filter((s) => s[1] - s[0] > 0.04);
      S.forEach((s, i) => { const n = Math.max(1, Math.round((s[1] - s[0]) / (r0 * 1.9))), e = (s[1] - s[0]) / n; if (n > 1) q.hit(s[0] + 0.02, 0, m - r0 * 0.6, s[1] - 0.02, s[2] - 0.05, m + r0 * 0.6, 'wood'); for (let k = 0; k < n; k++) { const h = s[2] - 0.05 * q.h(i * 7 + k + 60), a = s[0] + (k + 0.5) * e, r = Math.max(r0 * 0.97, e / 2 * 0.99); p.pole(a, m, r, h, i * 5 + k + 20, 14, SRC[Math.floor(q.h(k + i * 3 + 90) * 3)]); q.hit(a - r * 0.62, 0, m - r * 0.9, a + r * 0.62, h, m + r * 0.9, 'wood'); } });
    },
    // the cave's stones laid on each other, moss along their heads
    low(q, a0, a1, b0, b1) { const p = shroom(q), n = Math.max(1, Math.round((a1 - a0) / 0.8)); for (let j = 0; j < 2; j++) for (let i = 0; i < n + j; i++) { const u0 = lerp(a0, a1, Math.max(0, (i - j * 0.5) / n)), u1 = lerp(a0, a1, Math.min(1, (i + 1 - j * 0.5) / n)), d = 0.02 + 0.03 * q.h(i * 3 + j + 40), v = 0.75 + 0.3 * q.h(i + j * 9 + 50); p.box('srRock', u0 + 0.008, j * 0.5 + 0.005, b0 + d, u1 - 0.008, j ? LOW - 0.055 : 0.49, b1 - d, [v, v, v * 1.06]); } p.box('srMoss', a0 - 0.01, LOW - 0.06, b0 - 0.01, a1 + 0.01, LOW, b1 + 0.01, [1, 1, 1], { uv: 2 }); q.hit(a0, 0, b0, a1, LOW, b1, 'stone'); },
    P(q) { const p = shroom(q), r = 0.74, H = 3.3; p.pole(0, 0, r, H, 7, 22, SRC[0]); p.round(0, 0, r, H); },
    W(q) { this.run(q, -2.2, 2.2, -0.38, 0.38, [[-2.2, 2.2, H3]]); },
    B(q) { this.run(q, -2.6, 2.6, -0.38, 0.38, [[-2.6, -1.0, 2.6], [-1.0, 0.9, 1.75], [0.9, 2.6, 0.95]]); },
    L(q) { this.low(q, -1.75, 1.75, -0.34, 0.34); },
    U(q) { const p = shroom(q), r = 0.86; p.pole(0, 0, r, LOW, 9, 22, SRC[2]); p.round(0, 0, r, LOW); },
    C(q) { this.P(q.sub(0, 0, 0, 5)); for (const t of [0, 2]) { const h = q.sub(0, 0, t, 9), w = this.arm; this.run(h, -3.65, -0.7, -w, w, [[-3.65, -2.95, 1.8], [-2.95, -0.7, 2.6]]); this.low(h.sub(-3.65 + w, w + (2.85 - w) / 2, 1, 3), -(2.85 - w) / 2, (2.85 - w) / 2, -w, w); } },
    M(q) { const w = 0.34; for (const t of [0, 2]) this.low(q.sub(0, 0, t, 4), 0.5, 2.75, -w, w); const p = shroom(q); p.pole(0, 0, 0.56, 2.16, 6, 18, SRC[1]); p.round(0, 0, 0.56, 2.16); },
  });

  // ---------------- the neon street: hoardings of steel, concrete blocks stacked in steps, road walls, beer cases, a pillar of signs. Drawn
  // with the field's own hand (field_neon.js, G.Neon.T), as the backrooms are: its light lies in the colours of what is drawn
  function neon(q) {
    if (q.nn) return q.nn;
    const T = G.Backroom.T, M = q.M, w = M.w || G.world, r = q.r, y0 = q.y0, B = { _grp: (k) => M.g[k] || (M.g[k] = { p: [], n: [], u: [], c: [], i: [] }), geo: (k, g, m, o) => M.geo(k, g, m, Object.assign({ gy: y0 - 9 }, o)) }, m = T.MM(q.X(0, 0), y0, q.Z(0, 0), 0, -r * PI / 2, 0);
    const lit = (a, y, b) => (w && w._nn ? w._nn.light(q.X(a, b), y0 + y, q.Z(a, b)) : [0.9, 0.9, 1]);
    // (o.raw: gives its own light. Cut every metre or so along, so that the light runs over it)
    const box = (mk, a0, ya, b0, a1, yb, b1, c, o) => { const n = o && o.raw ? 1 : Math.max(1, Math.round((a1 - a0) / 1.2)); for (let i = 0; i < n; i++) { const u0 = lerp(a0, a1, i / n), u1 = lerp(a0, a1, (i + 1) / n), L = o && o.raw ? [1, 1, 1] : lit((u0 + u1) / 2, (ya + yb) / 2, (b0 + b1) / 2); T.bxm(B, m, mk, u0, ya, b0, u1, yb, b1, { uv: (o && o.uv) || 2, g: 0, tint: c.map((v, k) => v * L[k]), uo: (o && o.uo) || 0 }); } };
    // (a picture off the sheet of signs on a face that looks along b, f its way)
    const pic = (mk, a, y, b, f, hw, hh, cell, k) => { const P = (s, t) => [q.X(a + s * hw * f, b), y0 + y + t * hh, q.Z(a + s * hw * f, b)], n = [q.X(0, f) - q.X(0, 0), 0, q.Z(0, f) - q.Z(0, 0)]; T.quad(B._grp(mk), [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], n, [[cell[0], cell[1]], [cell[2], cell[1]], [cell[2], cell[3]], [cell[0], cell[3]]], [k, k, k]); };
    return (q.nn = { T, B, box, pic, hue: G.Neon.T.HUE[Math.floor(q.h(3) * 8)][0] });
  }
  const CC = [0.8, 0.8, 0.86], ST = [0.34, 0.36, 0.42];
  field('neon', {
    st: { mk: 'nnConc', tr: 'nnConc' }, arm: 0.36, edge: 0.56,
    // blocks of concrete, each course a hand proud of the joint under it
    run(q, a0, a1, b0, b1, S) {
      const p = neon(q); S = S.map((s) => [Math.max(a0, s[0]), Math.min(a1, s[1]), s[2]]).filter((s) => s[1] - s[0] > 0.04);
      S.forEach((s, i) => { const n = Math.max(1, Math.round(s[2] / 0.72)), h = s[2] / n; for (let k = 0; k < n; k++) p.box('nnConc', s[0], k * h, b0, s[1], (k + 1) * h - 0.025, b1, CC.map((v) => v * (0.82 + 0.26 * q.h(i * 7 + k + 60))), { uv: 3, uo: q.h(i + k * 5 + 70) }); p.box('nnBlack', s[0] + 0.02, 0, b0 + 0.02, s[1] - 0.02, s[2] - 0.03, b1 - 0.02, [1, 1, 1], { raw: 1 }); q.hit(s[0], 0, b0, s[1], s[2] - 0.025, b1); });
    },
    low(q, a0, a1, b0, b1) { const p = neon(q); p.box('nnConc', a0, 0, b0, a1, LOW, b1, CC, { uv: 3 }); q.hit(a0, 0, b0, a1, LOW, b1); for (const f of [-1, 1]) { const b = f > 0 ? b1 : b0; p.box('nnPlas', a0 + 0.1, 0.84, Math.min(b, b + f * 0.012), a1 - 0.1, 0.98, Math.max(b, b + f * 0.012), [0.9, 0.44, 0.08]); } },
    // a pillar of signs
    P(q) {
      const p = neon(q), s = 0.58, H = 3.4, c = p.hue; p.box('nnConc', -s - 0.1, 0, -s - 0.1, s + 0.1, 0.3, s + 0.1, CC, { uv: 3 }); q.hit(-s - 0.1, 0, -s - 0.1, s + 0.1, 0.3, s + 0.1); p.box('nnSteel', -s, 0.3, -s, s, H, s, ST); q.hit(-s, 0.3, -s, s, H, s, 'metal');
      const i = Math.floor(q.h(5) * 16); for (const f of [-1, 1]) { p.pic('nnSign', 0, 1.95, f * (s + 0.012), f, 0.3, 1.2, G.Neon.T.cellT(i), 1.1); for (const a of [-0.46, 0.46]) p.box('nnTube', a - 0.02, 0.5, Math.min(f * s, f * (s + 0.03)), a + 0.02, H - 0.2, Math.max(f * s, f * (s + 0.03)), c.map((v) => v * 1.7), { raw: 1 }); }
      const sq = q.sub(0, 0, 1, 0), k = neon(sq); for (const f of [-1, 1]) k.pic('nnSign', 0, 1.95, f * (s + 0.012), f, 0.3, 1.2, G.Neon.T.cellT((i + 5) % 16), 1.1);
    },
    // a hoarding: slats of steel between posts, a lit board over the middle of it
    W(q) {
      const p = neon(q), w = 0.2; p.box('nnSlat', -2.2, 0.12, -w + 0.02, 2.2, H3 - 0.1, w - 0.02, [0.5, 0.53, 0.6], { uv: 1 }); p.box('nnConc', -2.2, 0, -w - 0.06, 2.2, 0.14, w + 0.06, CC, { uv: 3 }); p.box('nnSteel', -2.2, H3 - 0.12, -w, 2.2, H3, w, ST); for (const a of [-2.14, -0.72, 0.72, 2.14]) p.box('nnSteel', a - 0.06, 0.14, -w, a + 0.06, H3 - 0.12, w, ST); q.hit(-2.2, 0, -w, 2.2, H3, w, 'metal'); q.hit(-2.2, 0, -w - 0.06, 2.2, 0.14, w + 0.06);
      const i = Math.floor(q.h(6) * 32); for (const f of [-1, 1]) p.pic('nnSign', 0, 2.2, f * (w + 0.015), f, 1.3, 0.325, G.Neon.T.cellW((i + (f > 0 ? 0 : 9)) % 32), 1.1);
    },
    B(q) { this.run(q, -2.6, 2.6, -0.36, 0.36, [[-2.6, -1.0, 2.6], [-1.0, 0.9, 1.8], [0.9, 2.6, 0.92]]); },
    L(q) { this.low(q, -1.75, 1.75, -0.3, 0.3); },
    // beer cases on a pallet
    U(q) {
      const p = neon(q), C = [[0.85, 0.62, 0.08], [0.72, 0.14, 0.1], [0.14, 0.3, 0.6]], h = (LOW - 0.14) / 3; p.box('nnPlas', -1.02, 0, -0.74, 1.02, 0.14, 0.74, [0.42, 0.3, 0.18]); q.hit(-1.02, 0, -0.74, 1.02, LOW, 0.74, 'wood');
      for (let i = 0; i < 4; i++) for (const f of [-1, 1]) for (let k = 0; k < 3; k++) { const c = C[Math.floor(q.h(i * 9 + f + k * 3 + 80) * 3)], a = -1.02 + i * 0.51, y = 0.14 + k * h; p.box('nnPlas', a + 0.008, y, f > 0 ? 0.006 : -0.735, a + 0.502, y + h - 0.012, f > 0 ? 0.735 : -0.006, c); p.box('nnBlack', a + 0.16, y + h * 0.58, f > 0 ? 0.735 : -0.738, a + 0.35, y + h * 0.76, f > 0 ? 0.738 : -0.735, [1, 1, 1], { raw: 1 }); }
    },
    C(q) { this.P(q.sub(0, 0, 0, 5)); for (const t of [0, 2]) { const h = q.sub(0, 0, t, 9), w = this.arm; this.run(h, -3.65, -0.7, -w, w, [[-3.65, -2.6, 1.8], [-2.6, -0.7, 2.6]]); this.low(h.sub(-3.65 + w, w + (2.85 - w) / 2, 1, 3), -(2.85 - w) / 2, (2.85 - w) / 2, -w, w); } },
    M(q) { const w = 0.34; for (const t of [0, 2]) this.low(q.sub(0, 0, t, 4), 0.56, 2.75, -w, w); this.run(q, -0.56, 0.56, -w, w, [[-0.56, 0.56, 2.16]]); },
  });

  // ---------------- the station: bulkheads in white panels on a dark foot, an orange edge along the tops one can stand on; racks, a padded
  // column, crates (field_station.js: its own surfaces, all of them square to the room)
  const S_W = [0.93, 0.94, 0.95], S_G = [0.55, 0.57, 0.6], S_D = [0.3, 0.31, 0.33], S_O = [0.8, 0.25, 0.03], S_L = [0.5, 0.95, 1.5];
  field('station', {
    st: { mk: 'stPanel', tr: 'stPlain' }, arm: 0.36, edge: 0.6,
    // one stretch of it: foot, body in panels a metre or so wide, cap; a strip of light let into both faces
    leaf(q, a0, a1, b0, b1, h, k) {
      const o = (t, c) => ({ tint: q.t(k + t, 0.96, c), n: 0, chip: 0, uv: 2.4 }), n = Math.max(1, Math.round((a1 - a0) / 1.1)), top = h - 0.1; q.box('stDark', a0, -0.01, b0, a1, 0.2, b1, 0.012, o(1, S_G));
      for (let i = 0; i < n; i++) { const x = lerp(a0, a1, i / n), y = lerp(a0, a1, (i + 1) / n); q.box('stPlain', x + 0.006, 0.2, b0, y - 0.006, top, b1, 0.03, o(i + 2, S_W)); if (h > 1.3) for (const f of [-1, 1]) q.box('stDark', x + 0.12, 0.42, f > 0 ? b1 : b0 - 0.012, y - 0.12, 0.78, f > 0 ? b1 + 0.012 : b0, 0, o(i + 20, S_G)); }
      if (h > 1.7) for (const f of [-1, 1]) q.box('stLamp', a0 + 0.1, 1.36, f > 0 ? b1 : b0 - 0.006, a1 - 0.1, 1.4, f > 0 ? b1 + 0.006 : b0, 0, { tint: S_L, n: 0, chip: 0 });
      q.box('stDark', a0, top, b0, a1, h, b1, 0.015, o(3, S_G)); for (const f of [-1, 1]) q.box('stPlain', a0, h - 0.07, f > 0 ? b1 - 0.002 : b0 - 0.012, a1, h - 0.02, f > 0 ? b1 + 0.012 : b0 + 0.002, 0, o(4, S_O)); q.hit(a0, 0, b0, a1, h, b1, 'metal');
    },
    run(q, a0, a1, b0, b1, S) { S.forEach((s, i) => { const x = Math.max(a0, s[0]), y = Math.min(a1, s[1]); if (y - x > 0.05) this.leaf(q, x, y, b0, b1, s[2], i * 7 + 30); }); },
    low(q, a0, a1, b0, b1) { this.leaf(q, a0, a1, b0, b1, LOW, 11); },
    // (a column: padded faces between steel corners, a ring of light about it)
    P(q) { const o = (t, c) => ({ tint: q.t(t, 0.96, c), n: 0, chip: 0, uv: 1.2 }); q.box('stDark', -0.7, -0.01, -0.7, 0.7, 0.34, 0.7, 0.03, o(1, S_G)); q.box('stPad', -0.6, 0.34, -0.6, 0.6, 3.5, 0.6, 0.05, o(2, S_W)); for (const a of [-1, 1]) for (const b of [-1, 1]) q.box('stSteel', a > 0 ? 0.52 : -0.62, 0.34, b > 0 ? 0.52 : -0.62, a > 0 ? 0.62 : -0.52, 3.5, b > 0 ? 0.62 : -0.52, 0.01, o(3, S_G)); q.box('stLamp', -0.61, 2.3, -0.61, 0.61, 2.36, 0.61, 0, { tint: S_L, n: 0, chip: 0 }); q.box('stDark', -0.7, 3.5, -0.7, 0.7, 3.76, 0.7, 0.03, o(4, S_G)); q.hits([[-0.69, 0, -0.69, 0.69, 0.33, 0.69], [-0.61, 0.33, -0.61, 0.61, 3.5, 0.61], [-0.69, 3.5, -0.69, 0.69, 3.75, 0.69]], 'metal'); },
    // (racks back to back, their screens and the lights of what runs in them)
    W(q) {
      const o = (t, c) => ({ tint: q.t(t, 0.96, c), n: 0, chip: 0, uv: 2 }), n = 5, w = 4.4 / n, H = 2.7; q.box('stDark', -2.2, -0.01, -0.44, 2.2, 0.14, 0.44, 0.01, o(1, S_D)); q.box('stDark', -2.2, H, -0.44, 2.2, H + 0.16, 0.44, 0.02, o(2, S_G));
      for (let i = 0; i < n; i++) { const a = -2.2 + i * w; q.box('stPlain', a + 0.005, 0.14, -0.42, a + w - 0.005, H, 0.42, 0.02, o(i + 3, S_W)); for (const f of [-1, 1]) { const b = f * 0.42, z = (d) => [Math.min(b, b + f * d), Math.max(b, b + f * d)], e = z(0.012), g = z(0.02); q.box('stBlack', a + 0.07, 0.26, e[0], a + w - 0.07, H - 0.12, e[1], 0, o(9, S_D)); for (let j = 0; j < 7; j++) { const y = 0.36 + j * 0.31, l = q.h(i * 9 + j + f * 40 + 60); q.box('stDark', a + 0.1, y, g[0], a + w - 0.1, y + 0.25, g[1], 0, o(j + 12, S_G)); const m = z(0.024); q.box('stLamp', a + 0.14, y + 0.1, m[0], a + 0.14 + 0.05 + 0.3 * l, y + 0.13, m[1], 0, { tint: l < 0.18 ? [1.5, 0.4, 0.1] : S_L, n: 0, chip: 0 }); } } }
      q.hits([[-2.2, 0, -0.435, 2.2, H + 0.16, 0.435]], 'metal');
    },
    B(q) { this.run(q, -2.6, 2.6, -0.4, 0.4, fall(q, -2.6, 2.6, 2.6)); },
    L(q) { this.low(q, -1.75, 1.75, -0.4, 0.4); },
    // (two crates and one on top of them)
    U(q) { const box = (a0, y, b0, a1, h, b1, k) => { const o = (t, c) => ({ tint: q.t(k + t, 0.96, c), n: 0, chip: 0, uv: 1.4 }); q.box('stPlain', a0, y, b0, a1, y + h, b1, 0.05, o(1, k % 2 ? [0.85, 0.42, 0.14] : S_W)); for (const x of [a0 + 0.12, a1 - 0.24]) q.box('stDark', x, y, b0 - 0.012, x + 0.12, y + h + 0.008, b1 + 0.012, 0.01, o(2, S_D)); for (const f of [-1, 1]) q.box('stSteel', (a0 + a1) / 2 - 0.14, y + h * 0.55, f > 0 ? b1 : b0 - 0.02, (a0 + a1) / 2 + 0.14, y + h * 0.63, f > 0 ? b1 + 0.02 : b0, 0, o(3, S_G)); q.hit(a0, y, b0, a1, y + h, b1, 'metal'); }; const v = q.h(70) < 0.5 ? 1 : -1; box(-1.1, 0, -0.62, -0.02, 0.72, 0.62, 2); box(0.02, 0, -0.62, 1.1, 0.72, 0.62, 3); box(v > 0 ? -0.95 : -0.15, 0.72, -0.5, v > 0 ? 0.15 : 0.95, 0.5, 0.5, 4); },
    C(q) { this.P(q.sub(0, 0, 0, 5), 1); for (const t of [0, 2]) { const h = q.sub(0, 0, t, 9), w = this.arm; this.run(h, -3.65, -this.edge, -w, w, [[-3.65, -2.95, 1.75], [-2.95, -2.05, 2.5], [-2.05, -this.edge, 2.85]]); this.low(h.sub(-3.65 + w, w + (2.85 - w) / 2, 1, 3), -(2.85 - w) / 2, (2.85 - w) / 2, -w, w); } },
    M(q) { const w = this.arm; for (const t of [0, 2]) this.low(q.sub(0, 0, t, 4), 0.5, 2.75, -w, w); this.leaf(q, -0.5, 0.5, -w, w, 2.1, 40); },
  });

  // ---------------- the shopping mall: the white partitions it closes a shop with, set in steel, on a dark foot; a clad column; counters;
  // a stand of shelves, its goods on it (field_mall.js has their make: ML.T)
  const MW = [0.96, 0.95, 0.93], panel = (q, a0, a1, b0, b1, h, i) => {
    const n = Math.max(1, Math.round((a1 - a0) / 1.1)), w = (a1 - a0) / n, plain = { n: 0, chip: 0, uv: 2.4 }; q.box('mlDark', a0, -0.01, b0, a1, 0.12, b1, 0, Object.assign({ tint: q.t(i + 3, 0.95) }, plain));
    for (let k = 0; k < n; k++) q.box('mlWall', a0 + k * w + 0.004, 0.12, b0 + 0.012, a0 + (k + 1) * w - 0.004, h - 0.05, b1 - 0.012, 0.004, Object.assign({ tint: q.t(i * 5 + k + 20, 1, MW) }, plain));
    q.box('mlSteel', a0, h - 0.05, b0, a1, h, b1, 0.004, Object.assign({ tint: [0.86, 0.87, 0.9] }, plain)); for (const a of [a0, a1 - 0.03]) q.box('mlSteel', a, 0.12, b0, a + 0.03, h - 0.05, b1, 0, Object.assign({ tint: [0.8, 0.81, 0.84] }, plain));
    q.hit(a0, 0, b0, a1, h, b1, 'wood');
  };
  field('mall', {
    st: { mk: 'mlWall', tr: 'mlSteel' }, arm: 0.2, edge: 0.6,
    run(q, a0, a1, b0, b1, S) { S.forEach((s, i) => { const l = Math.max(a0, s[0]), r = Math.min(a1, s[1]); if (r - l > 0.05) panel(q, l, r, b0, b1, s[2], i * 7); }); },
    // (a counter: boards down its front, a dark top)
    low(q, a0, a1, b0, b1) {
      const o = { n: 0, chip: 0 }, n = Math.max(1, Math.round((a1 - a0) / 0.9)), w = (a1 - a0) / n; q.box('mlDark', a0, -0.01, b0, a1, 0.1, b1, 0, o); for (let k = 0; k < n; k++) q.box('mlWood', a0 + k * w + 0.003, 0.1, b0 + 0.01, a0 + (k + 1) * w - 0.003, LOW - 0.05, b1 - 0.01, 0.004, { n: 0, chip: 0, uv: 2, tint: q.t(k + 50, 1.02) });
      q.box('mlDark', a0, LOW - 0.05, b0, a1, LOW, b1, 0.006, { n: 0, chip: 0, uv: 2.4, tint: [1.2, 1.2, 1.25] }); q.hit(a0, 0, b0, a1, LOW, b1, 'wood');
    },
    P(q) {
      const o = { n: 0, chip: 0, uv: 2.4 }; q.sq('mlDark', 0, 0, 0.62, -0.01, 0.62, 0.24, 0.006, o); q.sq('mlWall', 0, 0, 0.6, 0.24, 0.6, 1.2, 0.006, Object.assign({ tint: q.t(1, 1, MW) }, o)); q.sq('mlSteel', 0, 0, 0.61, 1.2, 0.61, 1.26, 0, Object.assign({ tint: [0.86, 0.87, 0.9] }, o));
      q.sq('mlWall', 0, 0, 0.6, 1.26, 0.6, 3.48, 0.006, Object.assign({ tint: q.t(2, 1, MW) }, o)); q.sq('mlSteel', 0, 0, 0.62, 3.48, 0.62, 3.6, 0.004, Object.assign({ tint: [0.86, 0.87, 0.9] }, o)); q.hit(-0.61, 0, -0.61, 0.61, 3.6, 0.61);
    },
    W(q) { this.run(q, -2.2, 2.2, -0.2, 0.2, [[-2.2, 2.2, H3]]); },
    B(q) { this.run(q, -2.6, 2.6, -0.2, 0.2, [[-2.6, -1.1, 2.6], [-1.1, 0.4, 2.0], [0.4, 1.6, 1.5], [1.6, 2.6, 0.9]]); },
    L(q) { this.low(q, -1.75, 1.75, -0.3, 0.3); },
    // (parcels off a stand: three wide, two high, a lid on each)
    U(q) {
      const C = [[0.86, 0.4, 0.36], [0.34, 0.5, 0.66], [0.9, 0.76, 0.46], [0.42, 0.6, 0.48], [0.88, 0.86, 0.82]], put = (a0, y, b0, a1, h, b1, k) => { const c = C[Math.floor(q.h(k + 60) * 5)], o = { n: 0, chip: 0, uv: 2 }; q.box('mlPaint', a0 + 0.012, y, b0 + 0.012, a1 - 0.012, y + h - 0.12, b1 - 0.012, 0.004, Object.assign({ tint: c.map((v) => v * 0.92) }, o)); q.box('mlPaint', a0, y + h - 0.12, b0, a1, y + h, b1, 0.004, Object.assign({ tint: c }, o)); q.hit(a0, y, b0, a1, y + h, b1, 'wood'); };
      for (const [i, a0, a1] of [[0, -1.18, -0.4], [1, -0.4, 0.42], [2, 0.42, 1.18]]) { put(a0, 0, -0.66, a1, 0.64, 0, i); put(a0, 0, 0, a1, 0.64, 0.66, i + 4); } put(-1, 0.64, -0.5, 0.1, 0.58, 0.5, 9); put(0.1, 0.64, -0.5, 0.95, 0.4, 0.5, 11);
    },
  });

  // ---------------- the broken world: pieces of walls, of brick, sky, turf or a picture drawn out long, squares of them gone back to the bare grid, red where they are
  // broken off; a pillar whose middle has slipped; a block in its frame. Drawn with the field's own surfaces (field_glitch.js, G.Glitch.T)
  function glitch(q) {
    if (q.gl) return q.gl;
    const T = G.Backroom.T, M = q.M, w = M.w || G.world, y0 = q.y0, B = { _grp: (k) => M.g[k] || (M.g[k] = { p: [], n: [], u: [], c: [], i: [] }), geo: (k, g, m, o) => M.geo(k, g, m, Object.assign({ gy: y0 - 9 }, o)) }, m = T.MM(q.X(0, 0), y0, q.Z(0, 0), 0, -q.r * PI / 2, 0), UV = { glPaint: 2, glCore: 1.6, glBrick: 2, glPlas: 3, glSky: 8 };
    const lit = (a, y, b) => (w && w._gl ? w._gl.light(q.X(a, b), y0 + y, q.Z(a, b)) : [1, 0.98, 0.95]);
    const box = (mk, a0, ya, b0, a1, yb, b1, c) => { const L = lit((a0 + a1) / 2, (ya + yb) / 2, (b0 + b1) / 2); T.bxm(B, m, mk, a0, ya, b0, a1, yb, b1, { uv: UV[mk] || 4, g: 0, tint: (c || [1, 1, 1]).map((v, k) => v * L[k]) }); };
    // a stretch of wall h high: squares of half a metre or so, its finish a little in from its face where the grid is bare; its head red
    const wall = (a0, a1, b0, b1, h, k) => { const n = Math.max(1, Math.round((a1 - a0) / 0.62)), r = Math.max(1, Math.round((h - 0.05) / 0.6)), mk = ['glSky', 'glSmear', 'glLawn', 'glMiss', 'glBrick', 'glPaper'][Math.floor(q.h(k + 3) * 5.99)]; for (let i = 0; i < n; i++) for (let j = 0; j < r; j++) { const u0 = lerp(a0, a1, i / n), u1 = lerp(a0, a1, (i + 1) / n), v0 = lerp(0, h - 0.05, j / r), v1 = lerp(0, h - 0.05, (j + 1) / r), g = q.h(k + i * 7 + j * 3 + 11) < (j === r - 1 ? 0.5 : 0.16), e = g ? 0.02 : 0; box(g ? 'glGrid' : mk, u0, v0, b0 + e, u1, v1, b1 - e); } box('glCore', a0 + 0.005, h - 0.05, b0 + 0.005, a1 - 0.005, h, b1 - 0.005, [1.1, 1, 1]); };
    return (q.gl = { box, wall });
  }
  field('glitch', {
    st: { mk: 'glStone', tr: 'glGrid' }, arm: 0.34, edge: 0.5,
    run(q, a0, a1, b0, b1, S) { const p = glitch(q); S.forEach((s, i) => { const u0 = Math.max(a0, s[0]), u1 = Math.min(a1, s[1]); if (u1 - u0 < 0.04) return; p.wall(u0, u1, b0, b1, s[2], i * 17); q.hit(u0, 0, b0, u1, s[2], b1, 'stone'); }); },
    low(q, a0, a1, b0, b1) { const p = glitch(q), n = Math.max(1, Math.round((a1 - a0) / 0.9)); for (let i = 0; i < n; i++) { const u0 = lerp(a0, a1, i / n), u1 = lerp(a0, a1, (i + 1) / n), g = q.h(i + 31) < 0.3; p.box(g ? 'glGrid' : ['glSmear', 'glSky', 'glLawn'][Math.floor(q.h(i + 61) * 2.99)], u0, 0, b0, u1, LOW - 0.05, b1); } p.box('glCore', a0 + 0.005, LOW - 0.05, b0 + 0.005, a1 - 0.005, LOW, b1 - 0.005, [1.1, 1, 1]); q.hit(a0, 0, b0, a1, LOW, b1, 'stone'); },
    P(q) { const p = glitch(q), r = 0.62, H = 3.4, d = q.h(41) < 0.5 ? 0.2 : -0.2; for (const [e, y0, y1, k] of [[0, 0, 1.3, q.h(42) < 0.5 ? 'glSmear' : 'glBrick'], [d, 1.3, 2.3, q.h(43) < 0.5 ? 'glSky' : 'glMiss'], [0, 2.3, H, 'glGrid']]) { p.box(k, e - r, y0 + (y0 ? 0.03 : 0), -r, e + r, y1 - 0.03, r, [1.05, 1.04, 1]); p.box('glCore', e - r + 0.01, y1 - 0.03, -r + 0.01, e + r - 0.01, y1, r - 0.01, [1.1, 1, 1]); if (y0) p.box('glCore', e - r + 0.01, y0, -r + 0.01, e + r - 0.01, y0 + 0.03, r - 0.01, [1.1, 1, 1]); q.hit(e - r, y0, -r, e + r, y1, r, 'stone'); } },
    W(q) { this.run(q, -2.2, 2.2, -0.34, 0.34, [[-2.2, 1.2, H3], [1.2, 2.2, H3 - 0.6]]); },
    B(q) { this.run(q, -2.6, 2.6, -0.34, 0.34, [[-2.6, -1.0, 2.6], [-1.0, 0.9, 1.75], [0.9, 2.6, 0.95]]); },
    L(q) { this.low(q, -1.75, 1.75, -0.34, 0.34); },
    U(q) { const p = glitch(q), r = 0.72, t = 0.07, c = q.h(51) < 0.5 ? [0.2, 0.34, 0.35] : [0.42, 0.13, 0.19]; p.box(q.h(52) < 0.5 ? 'glGrid' : 'glTile', -r + 0.03, 0.03, -r + 0.03, r - 0.03, LOW - 0.03, r - 0.03); for (const a of [-1, 1]) for (const b of [-1, 1]) { const P2 = (s) => (s > 0 ? [r - t, r] : [-r, -r + t]), A = P2(a), D = P2(b), Y = b > 0 ? [LOW - t, LOW] : [0, t]; p.box('glPaint', A[0], 0, D[0], A[1], LOW, D[1], c); p.box('glPaint', -r + t, Y[0], A[0], r - t, Y[1], A[1], c); p.box('glPaint', A[0], Y[0], -r + t, A[1], Y[1], r - t, c); } q.hit(-r, 0, -r, r, LOW, r, 'stone'); },
    C(q) { this.P(q.sub(0, 0, 0, 5)); for (const t of [0, 2]) { const h = q.sub(0, 0, t, 9), w = this.arm; this.run(h, -3.65, -0.66, -w, w, [[-3.65, -2.95, 1.8], [-2.95, -0.66, 2.6]]); this.low(h.sub(-3.65 + w, w + (2.85 - w) / 2, 1, 3), -(2.85 - w) / 2, (2.85 - w) / 2, -w, w); } },
    M(q) { const w = 0.34; for (const t of [0, 2]) this.low(q.sub(0, 0, t, 4), 0.5, 2.75, -w, w); this.run(q, -0.5, 0.5, -0.5, 0.5, [[-0.5, 0.5, 2.1]]); },
  });

  // ---------------- the whirlwind: a piece of a house wall in brick on its footing, broken off at the top; blocks of a road's edge in
  // concrete; a pier of a bridge with a band of paint; a steel bin (field_twister.js has their make)
  const TO = { n: 0, chip: 0, uv: 2 };
  field('twister', {
    st: { mk: 'twBrick', tr: 'twConc' }, arm: 0.3, edge: 0.6,
    run(q, a0, a1, b0, b1, S) { S.forEach((s, i) => { const l = Math.max(a0, s[0]), r = Math.min(a1, s[1]), h = s[2]; if (r - l < 0.05) return; q.box('twConc', l, -0.01, b0, r, 0.22, b1, 0, Object.assign({ tint: q.t(i + 3, 0.82) }, TO, { uv: 3 })); q.box('twBrick', l, 0.22, b0 + 0.015, r, h - 0.08, b1 - 0.015, 0, Object.assign({ tint: q.t(i + 9, 0.95) }, TO)); q.box('twConc', l, h - 0.08, b0, r, h, b1, 0.004, Object.assign({ tint: q.t(i + 5, 0.95) }, TO, { uv: 3 })); q.hit(l, 0, b0, r, h, b1, 'stone'); }); },
    low(q, a0, a1, b0, b1) { const n = Math.max(1, Math.round((a1 - a0) / 1.2)), w = (a1 - a0) / n; for (let k = 0; k < n; k++) q.box('twConc', a0 + k * w + 0.005, -0.01, b0, a0 + (k + 1) * w - 0.005, LOW, b1, 0.01, Object.assign({ tint: q.t(k + 50, 0.98) }, TO, { uv: 3 })); for (const b of [b0 - 0.006, b1]) q.box('twPaint', a0 + 0.1, 0.84, b, a1 - 0.1, 1.0, b + 0.006, 0, Object.assign({ tint: [0.82, 0.62, 0.12] }, TO)); q.hit(a0, 0, b0, a1, LOW, b1, 'stone'); },
    P(q) { q.sq('twConc', 0, 0, 0.72, -0.01, 0.72, 0.3, 0.006, Object.assign({ tint: q.t(1, 0.85) }, TO, { uv: 3 })); q.sq('twConc', 0, 0, 0.7, 0.3, 0.7, 3.5, 0.01, Object.assign({ tint: q.t(2, 0.98) }, TO, { uv: 3 })); for (const y of [1.1, 1.5]) q.sq('twPaint', 0, 0, 0.71, y, 0.71, y + 0.2, 0, Object.assign({ tint: [0.82, 0.62, 0.12] }, TO)); q.hit(-0.71, 0, -0.71, 0.71, 3.5, 0.71); },
    W(q) { this.run(q, -2.2, 2.2, -0.26, 0.26, [[-2.2, 2.2, H3]]); },
    B(q) { this.run(q, -2.6, 2.6, -0.26, 0.26, [[-2.6, -1.2, 2.6], [-1.2, 0.2, 2.0], [0.2, 1.5, 1.5], [1.5, 2.6, 0.9]]); },
    L(q) { this.low(q, -1.75, 1.75, -0.32, 0.32); },
    U(q) { q.box('twSteel', -1.1, 0.0, -0.7, 1.1, LOW - 0.06, 0.7, 0.006, Object.assign({ tint: [0.28, 0.44, 0.34] }, TO)); q.box('twSteel', -1.14, LOW - 0.06, -0.74, 1.14, LOW, 0.74, 0.004, Object.assign({ tint: [0.22, 0.34, 0.27] }, TO)); for (const u of [-0.8, -0.27, 0.27, 0.8]) for (const b of [-0.73, 0.7]) q.box('twSteel', u - 0.05, 0.05, b, u + 0.05, LOW - 0.07, b + 0.03, 0, Object.assign({ tint: [0.24, 0.38, 0.3] }, TO)); q.hit(-1.12, 0, -0.72, 1.12, LOW, 0.72, 'metal'); },
  });

  // ---------------- the tower being built: walls as the forms left them with rods out of their heads, beams of red steel in two layers, a
  // column cast square with rods in it. Drawn with the field's own surfaces (field_highrise.js, G.Highrise.T)
  function highrise(q) {
    if (q.hr) return q.hr;
    const T = G.Backroom.T, M = q.M, w = M.w || G.world, y0 = q.y0, B = { _grp: (k) => M.g[k] || (M.g[k] = { p: [], n: [], u: [], c: [], i: [] }), geo: (k, g, m, o) => M.geo(k, g, m, Object.assign({ gy: y0 - 9 }, o)) }, m = T.MM(q.X(0, 0), y0, q.Z(0, 0), 0, -q.r * PI / 2, 0);
    const lit = (a, y, b) => (w && w._hr ? w._hr.light(q.X(a, b), y0 + y, q.Z(a, b)) : [1, 0.97, 0.94]);
    const box = (mk, a0, ya, b0, a1, yb, b1, c, o) => { const n = Math.max(1, Math.round((a1 - a0) / 1.2)); for (let i = 0; i < n; i++) { const u0 = lerp(a0, a1, i / n), u1 = lerp(a0, a1, (i + 1) / n), L = lit((u0 + u1) / 2, (ya + yb) / 2, (b0 + b1) / 2); T.bxm(B, m, mk, u0, ya, b0, u1, yb, b1, { uv: (o && o.uv) || 3.6, g: 0, tint: c.map((v, k) => v * L[k]), uo: (o && o.uo) || 0 }); } };
    // rods out of a head, two rows along it; they stop nobody
    const rods = (a0, a1, b0, b1, y, h, k) => { const n = Math.max(1, Math.round((a1 - a0) / 0.32)); for (let i = 0; i <= n; i++) for (const b of [b0, b1]) { const a = lerp(a0, a1, i / n), e = h * (0.8 + 0.3 * q.h(i + k)), L = lit(a, y, b), d = (q.h(i + k + 9) - 0.5) * 0.08; T.tube(B, m, 'hrRebar', [a, y - 0.03, b], [a + d, y + e, b + d * 0.6], 0.015, [0.34 * L[0], 0.17 * L[1], 0.1 * L[2]], 5); } };
    // steel beams along a, their H seen at the ends
    const steel = (a0, a1, b0, b1, y, h) => { const n = Math.max(1, Math.round((b1 - b0) / 0.34)), d = (b1 - b0) / n, t = 0.035; for (let i = 0; i < n; i++) { const p = b0 + i * d + 0.006, r = p + d - 0.012, k = 0.88 + 0.22 * q.h(i + y * 7), c = [k, k, k]; box('hrSteel', a0, y, p, a1, y + t, r, c, { uv: 2 }); box('hrSteel', a0, y + h - t, p, a1, y + h, r, c, { uv: 2 }); box('hrSteel', a0 + 0.01, y + t, (p + r) / 2 - 0.02, a1 - 0.01, y + h - t, (p + r) / 2 + 0.02, c, { uv: 2 }); } };
    return (q.hr = { box, rods, steel });
  }
  field('highrise', {
    st: { mk: 'hrForm', tr: 'hrSteel' }, arm: 0.34, edge: 0.5,
    run(q, a0, a1, b0, b1, S) { const p = highrise(q); S.forEach((s, i) => { const u0 = Math.max(a0, s[0]), u1 = Math.min(a1, s[1]); if (u1 - u0 < 0.04) return; p.box('hrForm', u0, 0, b0, u1, s[2], b1, [1, 1, 1], { uo: q.h(i + 20) }); p.rods(u0 + 0.1, u1 - 0.1, b0 + 0.09, b1 - 0.09, s[2], 0.34, i * 13); q.hit(u0, 0, b0, u1, s[2], b1, 'stone'); }); },
    low(q, a0, a1, b0, b1) { const p = highrise(q), h = (LOW - 0.08) / 2; for (const u of [0.15, 0.85]) { const a = lerp(a0, a1, u); p.box('hrPly', a - 0.06, 0, b0, a + 0.06, 0.08, b1, [0.7, 0.66, 0.6], { uv: 1.8 }); } p.steel(a0, a1, b0, b1, 0.08, h); p.steel(a0, a1, b0, b1, 0.08 + h, h); p.box('hrSteel', a0 + 0.015, 0, b0 + 0.03, a1 - 0.015, LOW - 0.02, b1 - 0.03, [0.42, 0.4, 0.4], { uv: 2 }); q.hit(a0, 0, b0, a1, LOW, b1, 'metal'); },
    P(q) { const p = highrise(q), r = 0.66, H = 3.3; p.box('hrForm', -r, 0, -r, r, H, r, [1, 1, 1]); for (const y of [0.5, 2.6]) p.box('hrSteel', -r - 0.02, y, -r - 0.02, r + 0.02, y + 0.1, r + 0.02, [1, 1, 1], { uv: 2 }); p.rods(-r + 0.1, r - 0.1, -r + 0.1, r - 0.1, H, 0.6, 3); q.hit(-r, 0, -r, r, H, r, 'stone'); },
    W(q) { this.run(q, -2.2, 2.2, -0.36, 0.36, [[-2.2, 2.2, H3]]); },
    B(q) { this.run(q, -2.6, 2.6, -0.36, 0.36, [[-2.6, -1.0, 2.6], [-1.0, 0.9, 1.75], [0.9, 2.6, 0.95]]); },
    L(q) { this.low(q, -1.75, 1.75, -0.34, 0.34); },
    U(q) { const p = highrise(q), r = 0.78; for (let i = 0; i < 9; i++) { const y = 0.1 + i * (LOW - 0.1) / 9, e = 0.03 * (q.h(i + 40) - 0.5), k = 0.84 + 0.26 * q.h(i + 60); p.box('hrPly', -r + 0.016 + e, y, -r + 0.016 - e, r - 0.016 + e, y + (LOW - 0.1) / 9 - 0.012, r - 0.016 - e, [k, k, k], { uv: 1.8 }); } p.box('hrPly', -r + 0.02, 0, -r + 0.02, r - 0.02, LOW - 0.02, r - 0.02, [0.5, 0.46, 0.42], { uv: 1.8 }); for (const b of [-0.5, 0.5]) p.box('hrPly', -r, 0, b - 0.06, r, 0.1, b + 0.06, [0.7, 0.66, 0.6], { uv: 1.8 }); q.hit(-r, 0, -r, r, LOW, r, 'wood'); },
    C(q) { this.P(q.sub(0, 0, 0, 5)); for (const t of [0, 2]) { const h = q.sub(0, 0, t, 9), w = this.arm; this.run(h, -3.65, -0.66, -w, w, [[-3.65, -2.95, 1.8], [-2.95, -0.66, 2.6]]); this.low(h.sub(-3.65 + w, w + (2.85 - w) / 2, 1, 3), -(2.85 - w) / 2, (2.85 - w) / 2, -w, w); } },
    M(q) { const w = 0.34; for (const t of [0, 2]) this.low(q.sub(0, 0, t, 4), 0.5, 2.75, -w, w); this.run(q, -0.5, 0.5, -0.5, 0.5, [[-0.5, 0.5, 2.1]]); },
  });

  // ================================================================ made, stood up, taken away
  // cur: what stands in the room. nxt: what is being made for the next bout, a piece a frame, not in the room yet. word, word2: the host's own
  // (this bout's and the next one's), as they go out in 'vsg'. CV.n goes up whenever the room changes: whoever keeps places of it (vsbot.js)
  // works them out again
  let cur = null, nxt = null, word = null, word2 = null;
  CV.n = 0;
  const host = () => K.role === 'host', same = (b, w, d) => !!b && b.w === w && b.d[0] === d[0] && b.d[1] === d[1];
  const maker = (w) => MAKE[w.biome === 'crimson' ? 'void' : w.field] || MAKE.gate;
  CV.MAKE = MAKE;
  function start(w, d) {
    const R = survey(w), s = { mats: w.mats, deferred: [], footOut: [], _mason: null }, M = G.LevelGen.mason(s); M.w = w;
    return { w, d, L: CV.pieces(d, R.c), i: 0, y: R.y, of: maker(w), M, cols: [], keys: null, group: null };
  }
  // (two that lie less than 8 cm apart, 12 one over the other, as stone and bed do on either side of a joint, would let a shot and an eye through
  // between them: the one whose side is the more hidden by all that lies so near to it goes on to the other, both half the way where that is the same)
  const seal = (cols, i0) => {
    const L = cols.slice(i0), more = L.map(() => [0, 0, 0, 0, 0, 0]), hid = L.map(() => [0, 0, 0, 0, 0, 0]), N = [], go = (i, s, d) => { if (d > more[i][s]) more[i][s] = d; };
    const face = (c, x) => (x ? c[3] - c[0] : 1) * (x !== 1 ? c[4] - c[1] : 1) * (x !== 2 ? c[5] - c[2] : 1);
    for (let i = 0; i < L.length; i++) for (let j = 0; j < L.length; j++) if (i !== j) for (let x = 0; x < 3; x++) {
      const c = L[i], e = L[j], g = e[x] - c[x + 3]; if (g < -0.0041 || g > (x === 1 ? 0.1203 : 0.0803)) continue; let o = 1;
      for (let s = 0; s < 3; s++) if (s !== x) o *= Math.max(0, Math.min(c[s + 3], e[s + 3]) - Math.max(c[s], e[s])); if (o < 0.0021) continue;
      hid[i][x + 3] += o / face(c, x); hid[j][x] += o / face(e, x); N.push([i, j, x, g + 0.005]);
    }
    for (const [i, j, x, d] of N) { const fc = hid[i][x + 3], fe = hid[j][x]; if (Math.max(fc, fe) < 0.3013) continue; if (Math.abs(fc - fe) < 0.0207) { go(i, x + 3, d / 2 + 0.002); go(j, x, d / 2 + 0.002); } else if (fc > fe) go(i, x + 3, d); else go(j, x, d); }
    L.forEach((c, i) => { for (let s = 0; s < 6; s++) c[s] += s < 3 ? -more[i][s] : more[i][s]; });
  };
  // (nobody is to catch on what stands out less than a hand: a box the others of its piece would hide, were they 12 cm wider, stops shots alone.
  // The smallest first. One that goes up past the others stays: it is stood on)
  const HAND = 0.12;
  const ease = (cols, i0) => {
    const L = []; for (let i = i0; i < cols.length; i++) if (!cols[i][7]) L.push(cols[i]);
    const area = (c) => Math.round((c[3] - c[0]) * (c[5] - c[2]) * 1e3 + 0.137), by = L.map((c, i) => [area(c), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, i] of by) {
      const c = L[i], N = L.filter((o) => o !== c && !o[7] && o[4] > c[4] - 0.1 && o[1] < c[1] + 0.1 && o[0] - HAND < c[3] && o[3] + HAND > c[0] && o[2] - HAND < c[5] && o[5] + HAND > c[2]); if (!N.length) continue;
      const cut = (q) => { const s = [c[q], c[q + 3]]; for (const o of N) for (const v of [o[q] - HAND, o[q + 3] + HAND]) if (v > c[q] && v < c[q + 3]) s.push(v); return s.sort((a, b) => a - b); }, X = cut(0), Z = cut(2); let hid = true;
      for (let u = 1; u < X.length && hid; u++) for (let v = 1; v < Z.length && hid; v++) { if (X[u] - X[u - 1] < 1e-6 || Z[v] - Z[v - 1] < 1e-6) continue; const x = (X[u] + X[u - 1]) / 2, z = (Z[v] + Z[v - 1]) / 2; hid = N.some((o) => x > o[0] - HAND && x < o[3] + HAND && z > o[2] - HAND && z < o[5] + HAND); }
      if (hid) c[7] = 1;
    }
  };
  // (what stands in the middle is the same cover to both of them, whatever stone lies a little otherwise on either side: each box and the one it
  // falls on when the piece is turned about are made one another's likeness. Those with none to fall on - the broken top of a pier - become one
  // box over them all, as high as they are on the whole)
  const even = (cols, i0, x, z) => {
    const L = cols.slice(i0), T = [], turn = (c) => [2 * x - c[3], c[1], 2 * z - c[5], 2 * x - c[0], c[4], 2 * z - c[2]], done = new Set(), out = [];
    for (let i = 0; i < L.length; i++) for (let j = i; j < L.length; j++) { if (L[i][6] !== L[j][6] || L[i][7] !== L[j][7]) continue; const t = turn(L[j]); let m = 0; for (let q = 0; q < 6; q++) m = Math.max(m, Math.abs(L[i][q] - t[q])); if (m < 0.17) T.push([Math.round(m * 1e3 + 0.137), i, j]); }
    T.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    for (const [, i, j] of T) { if (done.has(i) || done.has(j)) continue; done.add(i).add(j); const t = turn(L[j]), c = L[i]; for (let q = 0; q < 6; q++) c[q] = (c[q] + t[q]) / 2; if (i !== j) { const u = turn(c); for (let q = 0; q < 6; q++) L[j][q] = u[q]; } }
    const odd = L.filter((c, i) => !done.has(i)); if (!odd.length) return;
    const rest = odd.slice(); while (rest.length) {
      const g = [rest.shift()]; for (let i = 0; i < rest.length;) if (Math.abs(rest[i][1] - g[0][1]) < 0.1 && rest[i][7] === g[0][7]) g.push(rest.splice(i, 1)[0]); else i++;
      let u = 0, v = 0, y0 = g[0][1], s = 0; for (const c of g) { u = Math.max(u, c[3] - x, x - c[0]); v = Math.max(v, c[5] - z, z - c[2]); s += (c[3] - c[0]) * (c[5] - c[2]) * (c[4] - y0); }
      out.push([x - u, y0, z - v, x + u, y0 + Math.min(s / (4 * u * v), Math.max(...g.map((c) => c[4])) - y0), z + v, g[0][6], g[0][7]]);
    }
    for (const c of odd) cols.splice(cols.indexOf(c), 1); for (const c of out) if (c[4] - c[1] > 0.03) cols.push(c);
  };
  const put = (of, M, cols, p, y) => { const i0 = cols.length; of[p.k](brush(M, cols, p, y), p.mid); if (p.mid) even(cols, i0, p.x, p.z); seal(cols, i0); ease(cols, i0); };
  // a step of the making: a piece, then a mesh for each material. false: all of it is made
  function step(b) {
    if (b.i < b.L.length) {
      const p = b.L[b.i++], n0 = b.cols.length;
      try { put(b.of, b.M, b.cols, p, b.y); } catch (e) { console.error(e); b.cols.length = n0; const r = rect(p.k, p.x, p.z, p.r); b.cols.push([r.x0, b.y, r.z0, r.x1, b.y + (TALLK[p.k] ? 2.4 : LOW), r.z1, 'stone']); b.M.box('block', r.x0, b.y, r.z0, r.x1, b.y + (TALLK[p.k] ? 2.4 : LOW), r.z1, 0.04, { gy: b.y }); }
      return true;
    }
    if (!b.keys) { b.group = new THREE.Group(); b.group.name = 'cover'; b.keys = Object.keys(b.M.g); }
    if (!b.keys.length) return false;
    // (the mason's own way of closing its account, a material at a time)
    const mk = b.keys.pop(), all = b.M.g; b.M.g = { [mk]: all[mk] }; b.M.built = false; try { b.M.build(b.group); } catch (e) { console.error(e); } delete all[mk]; b.M.g = all;
    return true;
  }
  const drop = (b) => { if (b && b.group) { if (b.group.parent) b.group.parent.remove(b.group); b.group.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); } };
  const ahead = (w, d) => { if (same(nxt, w, d) || same(cur, w, d)) return; drop(nxt); nxt = start(w, d); };
  const patch = (b) => { const w = b.w; if (w.navPatch) for (const p of b.L) { const r = rect(p.k, p.x, p.z, p.r); w.navPatch(r.x0 - 1, r.z0 - 1, r.x1 + 1, r.z1 + 1); } w._vn = null; };
  // (the ways over the floor are cells of a metre, one open as long as its middle is: a corner that stands a little way into a cell was walked
  // into. Those too near to pass by with a body are shut as well; patch opens them again)
  const NEAR = 0.46;
  const shut = (b) => {
    const w = b.w; if (!w.nb || w.L > 1) return;
    for (const c of b.cols) {
      if (c[7] || c[4] < b.y + 0.5 || c[1] > b.y + 1.7) continue;
      for (let z = Math.floor(c[2] - NEAR); z <= c[5] + NEAR; z++) for (let x = Math.floor(c[0] - NEAR); x <= c[3] + NEAR; x++) {
        if (x + 0.5 < c[0] - NEAR || x + 0.5 > c[3] + NEAR || z + 0.5 < c[2] - NEAR || z + 0.5 > c[5] + NEAR) continue;
        const i = w.navIdx(x + 0.5, z + 0.5); if (i >= 0 && Math.abs(w.nf[i] - b.y) < 0.3) w.nb[i] = 1;
      }
    }
  };
  function show(w, d) {
    if (same(cur, w, d)) return;
    const b = same(nxt, w, d) ? nxt : null; if (b) nxt = null; away();
    cur = b || start(w, d); while (step(cur)) { /* what is left of it, at once */ }
    cur.on = cur.cols.map((c) => { const q = w.addCollider(c[0], c[1], c[2], c[3], c[4], c[5], { surf: c[6] }); q.vis = true; q.cover = true; if (c[7]) q.shotOnly = true; return q; });
    (w.group || G.scene).add(cur.group); patch(cur); shut(cur); CV.n++;
  }
  // (its boxes: out of the grid that finds them, and off the end of the list. Not out of its middle - others are known by their number there)
  function away() {
    const b = cur; if (!b) return; cur = null; CV.n++;
    const w = b.w, S = new Set(b.on); for (const q of b.on) q.alive = false;
    for (const [k, a] of w.hash) if (a.some((q) => S.has(q))) w.hash.set(k, a.filter((q) => !S.has(q)));
    for (let L = w.colliders; L.length && L[L.length - 1].cover && !L[L.length - 1].alive;) L.pop();
    drop(b); patch(b);
  }
  CV.here = () => cur; CV.show = show; CV.away = away; CV.start = start; CV.step = step; CV._piece = put;

  // ---------------- the host (versus.js startBout): a bout begins. again: the same two once more after a draw, all as it was
  CV.bout = function (again) {
    const w = G.world; if (!w || !w.nf || !w.mats) return;
    if (!(again && word && same(cur, w, word))) { word = word2 && same(nxt, w, word2) ? word2 : CV.pick(w, word); word2 = null; }
    try { show(w, word); } catch (e) { console.error(e); away(); }
  };
  CV.tell = function (m) { if (word) m.cv = word; if (word2) m.cw = word2; };
  // everyone: the host's word heard (versus.js hear)
  const ON = { ready: 1, fight: 1, end: 1, rest: 1 };
  // (each word says the area whose room it was settled on for, venue.js: it is nothing to another room)
  CV.hear = function (m) {
    const w = G.world; if (!w || !w.nf || !w.mats) return;
    const ours = (d) => okWord(d) && (!d[2] || !K.Venue || d[2] === K.Venue.at(w));
    if (ON[m.ph] && ours(m.cv)) show(w, m.cv);
    if (ours(m.cw)) ahead(w, m.cw);
  };
  // the fights are over, or left
  CV.clear = function () { word = word2 = null; drop(nxt); nxt = null; away(); room = null; }; // (room holds the world it was read from: that whole area stayed in memory after it)
  // each frame: the next one is settled on while nobody fights, and made a little at a time
  CV.tick = function (ph) {
    const w = G.world; if ((cur && cur.w !== w) || (nxt && nxt.w !== w)) { CV.clear(); return; }
    if (host() && !word2 && w && w.nf && w.mats && (ph === 'rest' || ph === 'wait') && !(K.Venue && K.Venue.busy())) { word2 = CV.pick(w, word); ahead(w, word2); return; }
    if (nxt) { const t = now(); while (step(nxt) && now() - t < 2.5) { /* a few ms a frame */ } }
  };
})();
