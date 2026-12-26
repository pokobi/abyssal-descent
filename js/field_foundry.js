'use strict';
// 溶鉱炉 (foundry, the middle tier), on a framework of its own: a works over a lake of molten iron, and its machines still run.
// There is no floor: iron-plated work bays stand up out of the glowing melt at two heights, joined by catwalks (always a way across),
// and between them the machines move: carriages that shuttle across a gap and back, lifts that rise from a low bay to a high one,
// belts that carry whoever stands on them. The melt is lava as the halls' trench is (fields.js, player.js): fall in and you stand in it
// up to your ankles, burning, until you climb out by one of the iron ladders on the bays' sides and the landings' faces. A foe that
// goes in is lost (its body laid out on the ground by the edge). The hanging crucibles (gimmick_b.js) still pour over the low bays.
// Way in at the south, the gates on the landing at the north.
(function () {
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U, V = U.V;
  const P = () => G.Props, PG = () => G.Props.PG;
  const FO = () => F._foundry;
  const HT = 18, UP = 3.5, MELT = -5;
  // where a belt ends: the roller it runs over, two arrows of brass before it that say which way it goes (dir: 1 or -1 along it)
  function beltEnd(w, k, dir) {
    const dx = k.ax ? dir : 0, dz = k.ax ? 0 : dir, wd = (k.ax ? k.z1 - k.z0 : k.x1 - k.x0) - 0.3;
    const ex = k.ax ? (dir > 0 ? k.x1 : k.x0) : (k.x0 + k.x1) / 2, ez = k.ax ? (k.z0 + k.z1) / 2 : (dir > 0 ? k.z1 : k.z0);
    const at = (x, y, z, q, sx, sy, sz) => new THREE.Matrix4().compose(V(x, y, z), q, V(sx, sy, sz)), eu = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
    w.batch.geo('iron', PG().cyl8, at(ex - dx * 0.08, k.y, ez - dz * 0.08, k.ax ? eu(Math.PI / 2, 0, 0) : eu(0, 0, Math.PI / 2), 0.05, wd, 0.05), { tint: [0.75, 0.72, 0.68] });
    for (const u of [0.45, 0.75]) for (const s of [-1, 1]) {
      const vx = -dx * 0.2 - dz * s * 0.28, vz = -dz * 0.2 + dx * s * 0.28;
      w.batch.geo('brass', PG().box, at(ex - dx * u + vx / 2, k.y + 0.026, ez - dz * u + vz / 2, eu(0, Math.atan2(-vz, vx), 0), 0.37, 0.012, 0.07));
    }
  }

  function genFoundry(area, seed, extraChests, gates, kind) {
    const rng = new G.RNG(seed);
    const BS = 10, GAP = 4, PITCH = BS + GAP, nC = 5, nR = 5, ox = 4, oz = 15;
    const W = Math.ceil(ox * 2 + nC * PITCH - GAP), D = Math.ceil(oz + nR * PITCH - GAP + 13);
    const w = new G.World(W, D, 'foundry');
    w._fmask = new Uint8Array(W * D); w._floorDone = {}; w.platTops = [];
    w.killY = -8;
    const occ = H.Occ(W, D);
    FB.reserve(occ, W, D, gates);
    const layout = F.pickLayout(rng, 'foundry', ['works', 'gantries', 'belts']);
    w.layout = layout;
    const pz0 = oz - 2, pz1 = oz + nR * PITCH - GAP + 2;
    // ---- the landings, the melt below everything else
    w.solid('floor', 0, -1, 0, W, 0, pz0, { uv: 4 }); w.solid('rock', 0, -14, 0, W, -1, pz0, { uv: 6, grad: false });
    w.solid('floor', 0, -1, pz1, W, 0, D, { uv: 4 }); w.solid('rock', 0, -14, pz1, W, -1, D, { uv: 6, grad: false });
    // (the melt: a bed of it you stand in, a field of lava on it - its burning, its bubbles and its sound are the halls' trench's, fields.js -
    // drawn as it was, its top at MELT. Nothing stops you there but its bed: no dice are thrown for any of it)
    const MY = MELT - 0.03;
    { const c = w.addCollider(0, w.killY, pz0, W, MY, pz1, { surf: 'stone', noGrapple: true }); c.melt = true; }
    if (G.Fields) { G.Fields.add(w, 'lava', 0, pz0, W, pz1, { y: MY, noLight: true, deep: true }); w.fields[w.fields.length - 1].vdist = 4.5; } else w.visual('lava', 0, MY, pz0, W, MELT, pz1, { uv: 4, grad: false, skip: { bottom: true } });
    w.melt = { y: MY, z0: pz0, z1: pz1 };
    const inMelt = (x, z) => z > pz0 && z < pz1 && x > 0 && x < W;
    // for the foes it is still a drop they will not walk off into (single-storey edges: world.js edgeSafe), and where one that goes in is
    // laid out when it burns (nearestGround, settleBody): over the melt, what is under you is "the void" to them
    w.voidBelow = function (x, y, z) { const f = this.floorBelow(x, y + 0.5, z); return f < this.killY || (inMelt(x, z) && f < MY + 0.5); };
    // (the ground is looked at all the way from the body's centre out to the point asked about - its front - not at that point alone: a
    // gap narrower than a body, as the half metre between a bay's edge and a lift standing in the gap, was crossed with the front on the
    // far side and the centre out over the melt. Steps of 0.4 m: the narrowest gap here is that half metre)
    w.edgeSafe = function (p, nx, nz, airborne) {
      const ex = nx - p.x, ez = nz - p.z, n = Math.max(1, Math.ceil(Math.hypot(ex, ez) / 0.4));
      for (let k = n; k >= 1; k--) {
        const x = p.x + ex * k / n, z = p.z + ez * k / n;
        if (inMelt(x, z) && this.floorBelow(x, p.y + 0.5, z) < MY + 0.5) return !!airborne && this.floorBelow(p.x, p.y + 0.5, p.z) < MY + 0.5;
      }
      return true;
    };
    // (the nav keeps two storeys a cell - a catwalk over the melt, the melt under it - and the melt's is no way across for it: navHazard)
    // (and the molten iron in the molds on the bays: moldR, below)
    const moldR = [];
    w.navLayers = 2; w.navHazard = (x, y, z) => (inMelt(x, z) && y < MY + 0.5) || moldR.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && Math.abs(y - r.y) < 0.3);
    w.unsafeGround = (x, z) => inMelt(x, z) && G.player && G.player.pos.y < MY + 0.5;   // (the melt is never the place you are put back on)
    for (let x = 6; x < W; x += 13) for (let z = pz0 + 5; z < pz1; z += 13) w.addLight(x, MELT + 1.5, z, { flame: 0, intensity: 24, range: 21, color: '#ff6a20', emit: false, prio: 0.7 });
    w.solid('trim', 0, -0.4, pz0 - 0.4, W, 0.2, pz0, { uv: 1 }); w.solid('trim', 0, -0.4, pz1, W, 0.2, pz1 + 0.4, { uv: 1 });
    H.perimeter(w, rng, W, D, { gates, h: HT, top: HT + 2, beams: 0 });
    w.solid('rock', -3, HT, -3, W + 3, HT + 2, D + 3, { uv: 6, grad: false });
    // (the side walls stand on the landings' level: over the melt they are carried down into it on the bedrock the landings are cut
    // from - one face of rock from the walls' foot to under the melt's top, standing a hand out under their plinth, and a pier of it
    // under each pilaster. Without it the walls ended in the air at y 0 and the fog showed under them. Drawn only; no dice)
    for (const sx of [0, W]) {
      const s = sx ? -1 : 1;
      w.visual('rock', Math.min(sx - s * 1.2, sx + s * 0.3), MY - 0.6, pz0 - 0.4, Math.max(sx - s * 1.2, sx + s * 0.3), 0, pz1 + 0.4, { uv: 6, grad: false, skip: { bottom: true } });
      for (let z = 8; z < D - 2; z += 8) if (z > pz0 + 0.8 && z < pz1 - 0.8) w.visual('rock', Math.min(sx, sx + s * 1.05), MY - 0.6, z - 0.8, Math.max(sx, sx + s * 1.05), 0, z + 0.8, { uv: 6, grad: false, skip: { bottom: true } });
    }
    // ---- the bays (low ones at the landings' height, high ones on gantries), the catwalks of a tree over them
    const bays = [];
    for (let r = 0; r < nR; r++) for (let c = 0; c < nC; c++) {
      const hi = r > 0 && r < nR - 1 && rng.chance(layout === 'gantries' ? 0.55 : 0.3);
      bays.push({ c, r, x0: ox + c * PITCH, z0: oz + r * PITCH, x1: ox + c * PITCH + BS, z1: oz + r * PITCH + BS, y: hi ? UP : 0 });
    }
    const Bay = (c, r) => (c < 0 || r < 0 || c >= nC || r >= nR ? null : bays[r * nC + c]);
    for (const b of bays) {
      w.solid('iron', b.x0, -12, b.z0, b.x1, b.y - 0.3, b.z1, { uv: 3 });
      w.solid('iron', b.x0 - 0.1, b.y - 0.3, b.z0 - 0.1, b.x1 + 0.1, b.y, b.z1 + 0.1, { uv: 2, surf: 'metal' });
      for (const [x, z] of [[b.x0 + 0.4, b.z0 + 0.4], [b.x1 - 0.4, b.z0 + 0.4], [b.x0 + 0.4, b.z1 - 0.4], [b.x1 - 0.4, b.z1 - 0.4]]) w.visual('glow', x - 0.08, b.y - 0.28, z - 0.08, x + 0.08, b.y - 0.27, z + 0.08, { uv: 1, grad: false, tint: [1, 0.4, 0.1] });
      if (b.y > 0) for (const [x, z] of [[b.x0 + 1, b.z0 + 1], [b.x1 - 1, b.z0 + 1], [b.x0 + 1, b.z1 - 1], [b.x1 - 1, b.z1 - 1]]) w.visual('iron', x - 0.3, MELT, z - 0.3, x + 0.3, b.y - 0.3, z + 0.3, { uv: 1 });
      w.platTops.push({ x0: b.x0 + 1, z0: b.z0 + 1, x1: b.x1 - 1, z1: b.z1 - 1, y: b.y, cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2 });
    }
    const links = new Set(), lk = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
    { const seen = new Set([0]), st = [0]; while (st.length) { const i = st[st.length - 1], c = i % nC, r = (i / nC) | 0; const nb = [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]].filter(([a, b2]) => Bay(a, b2) && !seen.has(b2 * nC + a)); if (!nb.length) { st.pop(); continue; } const [a, b2] = rng.pick(nb); const j = b2 * nC + a; seen.add(j); links.add(lk(i, j)); st.push(j); } }
    const walks = [];
    const catwalk = (x0, z0, x1, z1, y) => {
      w.solid('iron', x0, y - 0.25, z0, x1, y, z1, { uv: 1, tag: 'bridge', surf: 'metal' });
      const ax = x1 - x0 > z1 - z0;
      for (const s of [0, 1]) { if (ax) w.solid('iron', x0, y, s ? z1 - 0.08 : z0, x1, y + 1.0, s ? z1 : z0 + 0.08, { uv: 1 }); else w.solid('iron', s ? x1 - 0.08 : x0, y, z0, s ? x1 : x0 + 0.08, y + 1.0, z1, { uv: 1 }); }
      walks.push({ x0, z0, x1, z1, y, ax });
    };
    // where two joined bays differ in height, a stair on the low one runs up to the catwalk's level along the edge they share
    // (stairR: where each stair stands, with the floor before its foot. What is set on the bays keeps clear of them - a furnace stood in the
    // foot of one, and the bays behind it were left with a stair nobody could climb)
    const stairR = [], clearOf = (x0, z0, x1, z1) => !stairR.some((r) => x1 > r[0] - 0.2 && x0 < r[2] + 0.2 && z1 > r[1] - 0.2 && z0 < r[3] + 0.2), FOOT = 1.4;
    const joinBays = (a, b, at) => {
      const y = Math.max(a.y, b.y), wd = 1.8, lo = a.y < b.y ? a : b.y < a.y ? b : null;
      if (lo) lo.stairs = true; // (no crucible over a bay with a stair in it: its pour wants the floor clear)
      if (a.r === b.r) {
        const [l, rr] = a.c < b.c ? [a, b] : [b, a], z = at;
        catwalk(l.x1, z - wd / 2, rr.x0, z + wd / 2, y);
        if (lo) { const run = LG.stairsLen(UP); if (lo === l) H.stairs(w, 'W', l.x1, z, wd, 0, UP, 'iron'); else H.stairs(w, 'E', rr.x0, z, wd, 0, UP, 'iron'); occ.mark(lo === l ? l.x1 - run - 0.5 : rr.x0, z - 1.5, lo === l ? l.x1 : rr.x0 + run + 0.5, z + 1.5); stairR.push(lo === l ? [l.x1 - run - FOOT, z - wd / 2, l.x1, z + wd / 2] : [rr.x0, z - wd / 2, rr.x0 + run + FOOT, z + wd / 2]); }
      } else {
        const [t, bt] = a.r < b.r ? [a, b] : [b, a], x = at;
        catwalk(x - wd / 2, t.z1, x + wd / 2, bt.z0, y);
        if (lo) { const run = LG.stairsLen(UP); if (lo === t) H.stairs(w, 'N', t.z1, x, wd, 0, UP, 'iron'); else H.stairs(w, 'S', bt.z0, x, wd, 0, UP, 'iron'); occ.mark(x - 1.5, lo === t ? t.z1 - run - 0.5 : bt.z0, x + 1.5, lo === t ? t.z1 : bt.z0 + run + 0.5); stairR.push(lo === t ? [x - wd / 2, t.z1 - run - FOOT, x + wd / 2, t.z1] : [x - wd / 2, bt.z0, x + wd / 2, bt.z0 + run + FOOT]); }
      }
    };
    const joins = [...links].map((key) => {
      const [a, b] = key.split(':').map((i) => bays[+i]), ax = a.r === b.r ? 'z' : 'x';
      return { a, b, ax, at: rng.range(Math.max(a[ax + '0'], b[ax + '0']) + 2.5, Math.min(a[ax + '1'], b[ax + '1']) - 2.5) };
    });
    // Two stairs on one low bay (each is 7 m of its 10 m) crossed as the dice fell: the foot of one under the other, and a corner of the bay
    // shut in between them. Those of a bay are moved along their edges, as little as it takes: two that rise to opposite edges stand side by
    // side; of two that rise to edges with a corner between them, one keeps to the side where the other's foot is
    for (const lo of bays) {
      const S = joins.filter((q) => q.a.y !== q.b.y && (q.a.y < q.b.y ? q.a : q.b) === lo).map((q) => {
        const hi = q.a === lo ? q.b : q.a, base = lo[q.ax + '0'];
        return { q, base, v: q.at - base, up: q.ax === 'z' ? hi.c > lo.c : hi.r > lo.r };
      });
      if (S.length < 2) continue;
      const by = (s, v, o) => (o.up ? v <= 2.15 : v >= BS - 2.15);
      const ok = (s, v, o, u) => (s.q.ax === o.q.ax ? Math.abs(v - u) >= 2.2 : by(s, v, o) || by(o, u, s));
      let best = null, bk = Infinity;
      const tryAt = (n, vs, k) => {
        if (k >= bk) return;
        if (n === S.length) { bk = k; best = vs.slice(); return; }
        for (const v of [S[n].v, 2.1, 3.9, 5, 6.1, BS - 2.1]) {
          let c = Math.abs(v - S[n].v); for (let m = 0; m < n; m++) if (!ok(S[n], v, S[m], vs[m])) c += 100;
          vs.push(v); tryAt(n + 1, vs, k + c); vs.pop();
        }
      };
      tryAt(0, [], 0); S.forEach((s, i) => { s.q.at = s.base + best[i]; });
    }
    for (const q of joins) joinBays(q.a, q.b, q.at);
    // the landings: catwalks from each landing to two or three bays of the row by it (those stand low)
    for (const [r, zA, zB] of [[0, pz0, oz], [nR - 1, oz + (nR - 1) * PITCH + BS, pz1]]) {
      for (const c of U.shuffle([...Array(nC).keys()], () => rng.next()).slice(0, 3)) { const b = Bay(c, r), x = rng.range(b.x0 + 2.5, b.x1 - 2.5); catwalk(x - 1, Math.min(zA, zB), x + 1, Math.max(zA, zB), 0); }
    }
    // ---- the machines in the other gaps: shuttles between bays of a height, lifts from a low bay to a high one
    w.movers = [];
    for (let r = 0; r < nR; r++) for (let c = 0; c < nC; c++) for (const [dc, dr] of [[1, 0], [0, 1]]) {
      const a = Bay(c, r), b = Bay(c + dc, r + dr); if (!b || links.has(lk(r * nC + c, (r + dr) * nC + c + dc)) || !rng.chance(0.55)) continue;
      const S = 3;
      if (a.y === b.y) {
        // a carriage: a plate on a rail that runs across the gap and back (a stop at each end)
        if (dc) { const z = rng.range(Math.max(a.z0, b.z0) + 2.5, Math.min(a.z1, b.z1) - 2.5); mover(w, a.x1 - S, z - S / 2, a.x1, z + S / 2, a.y, GAP + S, 0, 0, rng); }
        else { const x = rng.range(Math.max(a.x0, b.x0) + 2.5, Math.min(a.x1, b.x1) - 2.5); mover(w, x - S / 2, a.z1 - S, x + S / 2, a.z1, a.y, 0, 0, GAP + S, rng); }
      } else {
        // a lift in the gap: from the low bay's height up to the high bay's, and down again
        const lo = a.y < b.y ? a : b;
        if (dc) { const z = rng.range(Math.max(a.z0, b.z0) + 2.5, Math.min(a.z1, b.z1) - 2.5); mover(w, a.x1 + 0.5, z - S / 2, b.x0 - 0.5, z + S / 2, lo.y, 0, UP, 0, rng); }
        else { const x = rng.range(Math.max(a.x0, b.x0) + 2.5, Math.min(a.x1, b.x1) - 2.5); mover(w, x - S / 2, a.z1 + 0.5, x + S / 2, b.z0 - 0.5, lo.y, 0, UP, 0, rng); }
      }
    }
    // belts: some catwalks carry you along (you can walk against them)
    w.belts = [];
    for (const k of walks) if (rng.chance(layout === 'belts' ? 0.6 : 0.25)) {
      const s = rng.chance(0.5) ? 1 : -1, b = { x0: k.x0, z0: k.z0, x1: k.x1, z1: k.z1, y: k.y, dx: k.ax ? s : 0, dz: k.ax ? 0 : s, sp: 3.2 };
      w.belts.push(b);
      for (let u = 0; u < (k.ax ? k.x1 - k.x0 : k.z1 - k.z0); u += 0.8) { if (k.ax) w.visual('dark', k.x0 + u, k.y, k.z0 + 0.15, k.x0 + u + 0.4, k.y + 0.02, k.z1 - 0.15, { uv: 1, grad: false }); else w.visual('dark', k.x0 + 0.15, k.y, k.z0 + u, k.x1 - 0.15, k.y + 0.02, k.z0 + u + 0.4, { uv: 1, grad: false }); }
      beltEnd(w, k, s);
    }
    // ---- on the bays: furnaces, molds, anvils, coal; the crucibles over the low bays
    let live = 0;
    for (const b of U.shuffle(bays.slice(), () => rng.next())) {
      const t = rng.next(), x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
      if (b.y === 0 && !b.stairs && G.Gim && live < 2 && b.r > 0 && b.r < nR - 1) { G.Gim.addCrucible(w, x - 1, rng.range(6, 8), z, HT); live++; b.cru = true; occ.mark(b.x0 + 1, b.z0 + 1, b.x1 - 1, b.z1 - 1); w.platTops = w.platTops.filter((t) => !(t.cx > b.x0 && t.cx < b.x1 && t.cz > b.z0 && t.cz < b.z1)); continue; } // (its pour wants the floor clear: no chest there)
      // (the furnace: in the corner by the bay's far edge, in the other one where a stair stands in the first, nowhere where one stands in both)
      if (t < 0.3) { const fx = [b.x0 + 1, b.x1 - 4.2].find((q) => clearOf(q, b.z0 + 1, q + 3.2, b.z0 + 4.55)); if (fx !== undefined) smelter(w, rng, fx, b.z0 + 1, b.y); }
      // (a casting table: molds of molten iron in it - lava as the melt is, fields.js: step on one and it burns - the others gone dark)
      else if (t < 0.55) { const ok = clearOf(x - 3, z - 1.5, x + 3, z + 1.5); if (ok) w.solid('iron', x - 3, b.y, z - 1.5, x + 3, b.y + 0.45, z + 1.5, { uv: 1 }); for (let u = x - 2.5; u < x + 2.5; u += 1.4) { const hot = rng.chance(0.5); if (!ok) continue; if (hot && G.Fields) { G.Fields.add(w, 'lava', u, z - 1.1, u + 1.0, z + 1.1, { y: b.y + 0.45, noLight: true }); moldR.push({ x0: u, z0: z - 1.1, x1: u + 1.0, z1: z + 1.1, y: b.y + 0.45 }); } else w.visual('dark', u, b.y + 0.45, z - 1.1, u + 1.0, b.y + 0.47, z + 1.1, { uv: 1, grad: false }); } }
      else if (t < 0.75) { const ok = clearOf(x - 0.8, z - 0.3, x + 0.8, z + 0.5); for (let k = 0; k < rng.int(3, 6); k++) { const mk = rng.chance(0.3) ? 'gold' : 'iron'; if (ok) w.solid(mk, x - 0.8, b.y + k * 0.22, z - 0.3 + (k % 2) * 0.4, x + 0.8, b.y + k * 0.22 + 0.2, z + 0.1 + (k % 2) * 0.4, { uv: 1 }); } }
      else if (rng.chance(0.5) && G.Fields && clearOf(x - 1.2, z - 1.2, x + 1.2, z + 1.2)) G.Fields.add(w, 'vent', x - 1.2, z - 1.2, x + 1.2, z + 1.2, { y: b.y });
      if (rng.chance(0.5)) P().barrel(w, b.x1 - 1.2, b.z1 - 1.2, b.y, rng, rng.chance(0.4));
      if (rng.chance(0.6)) P().brazier(w, b.x0 + 1.2, b.y, b.z1 - 1.2, 0.8, true);
    }
    for (let i = 0; i < 6; i++) { const x = rng.range(6, W - 6), z = rng.range(pz0, pz1); w.batch.geo('iron', PG().cyl8, new THREE.Matrix4().compose(V(x, HT - 5, z), new THREE.Quaternion(), V(0.12, 10, 0.12))); }
    for (let x = 10; x < W - 6; x += 12) { LG.pillar(w, x, 5.5, 0, HT, 1.1); P().torch(w, x, 3.4, 6.2, 'pz'); }
    meltLadders(w, bays, walks, pz0, pz1, W, MY);
    // what is laid afterwards goes on the bays and the landings only
    occ.mark(0, pz0, W, pz1, 2);
    for (const b of bays) if (!b.cru) occ.mark(b.x0 + 0.5, b.z0 + 0.5, b.x1 - 0.5, b.z1 - 0.5, 0);
    w.groundTop = (x, z) => { if (z < pz0 || z > pz1) return 0; const b = bays.find((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1); return b ? b.y : null; };
    const made = FB.finish(w, rng, occ, W, D, area, kind, extraChests);
    if (made && !live && G.Gim) spareCrucible(made, bays, nR, seed, HT);
    return made;
  }
  // No bay of the middle rows was both low and without a stair (one foundry in twelve): one crucible all the same, where all that has been
  // laid leaves the floor clear for its pour - on a low bay of the middle rows if there is such a place, else on one of the rows by the
  // landings. Its own dice, thrown when all is laid: nothing else of the field comes out another way for it
  function spareCrucible(w, bays, nR, seed, HT) {
    const Gm = G.Gim, rg = new G.RNG((seed ^ 0x6c72) >>> 0), y = rg.range(6, 8), dx = Gm.crucibleDx(), low = U.shuffle(bays.filter((b) => b.y === 0), () => rg.next()), mid = (b) => b.r > 0 && b.r < nR - 1;
    const near = (r, x0, z0, x1, z1, x, z) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < r;
    // (ix, iz): where the iron lands, a round of r about it
    const clear = (ix, iz, r) => !w.query(ix - r, 0.1, iz - r, ix + r, 3, iz + r).some((c) => near(r, c.x0, c.z0, c.x1, c.z1, ix, iz))
      && !(w.fields || []).some((f) => !f.lavaDeep && near(r, f.x0, f.z0, f.x1, f.z1, ix, iz)) && !(w.movers || []).some((m) => near(r, Math.min(m.x0, m.x0 + m.dx), Math.min(m.z0, m.z0 + m.dz), Math.max(m.x1, m.x1 + m.dx), Math.max(m.z1, m.z1 + m.dz), ix, iz))
      && !(w.interactables || []).concat(w.gims || [], w.graves || []).some((q) => { const p = q.pos || q; return Math.hypot(p.x - ix, p.z - iz) < r + 0.8; })
      && w.boxFree(ix - dx - 1.7, y - 2, iz - 1.5, ix + 0.6, HT - 0.7, iz + 1.5);
    for (const r of [Gm.CR.r, 2.4]) for (const b of low.filter(mid).concat(low.filter((q) => !mid(q)))) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, L = [];
      for (let x = b.x0 + r; x <= b.x1 - r + 0.01; x += 0.5) for (let z = b.z0 + r; z <= b.z1 - r + 0.01; z += 0.5) L.push([x, z, Math.hypot(x - cx, z - cz)]);
      const at = L.sort((p, q) => p[2] - q[2]).find((p) => clear(p[0], p[1], r));
      if (at) { Gm.addCrucible(w, at[0] - dx, y, at[1], HT); return; }
    }
  }
  // the iron ladders out of the melt (strata.js climbs them: w.ladders): maintenance ladders, where they would be - by a bay's corner, at
  // the end of a landing's face - and no more of them than it takes to have one within 10 m walk of anywhere in the melt (the gaps between
  // the bays run as streets: the walk is measured along them, x and z apart). Where to put them: the places that reach most of what is
  // not yet reached, one by one (no dice: the same every time). Each is two iron stiles from the melt up past the edge, rungs every 0.3 m,
  // bolted to the side. Nothing stops you on them: you climb while you hold forward or jump in front of one, and at its head step off (dir)
  function meltLadders(w, bays, walks, pz0, pz1, W, MY) {
    w.ladders = w.ladders || [];
    const free = (x, z, r) => !walks.some((k) => x > k.x0 - r && x < k.x1 + r && z > k.z0 - r && z < k.z1 + r) && !(w.movers || []).some((m) => x > Math.min(m.x0, m.x0 + m.dx) - r && x < Math.max(m.x1, m.x1 + m.dx) + r && z > Math.min(m.z0, m.z0 + m.dz) - r && z < Math.max(m.z1, m.z1 + m.dz) + r);
    const clearTop = (x, z, y) => w.boxFree(x - 0.35, y + 0.1, z - 0.35, x + 0.35, y + 1.8, z + 0.35);
    const vb = (x0, y0, z0, x1, y1, z1) => w.visual('iron', Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1), { uv: 1, tint: [0.62, 0.58, 0.55] });
    // the places it could go: 1.1 m from each corner of each bay along both its sides, and the ends of the landings' faces by the bays
    const cand = [];
    const can = (x, z, y1, dir) => { if (z < pz0 + 0.4 || z > pz1 - 0.4 || x < 0.6 || x > W - 0.6) return; if (!free(x, z, 2.0) || !clearTop(x + dir[0], z + dir[1], y1)) return; cand.push({ x, z, y1, dir }); };
    for (const b of bays) for (const [cxa, cza, sx, sz] of [[b.x0, b.z0, 1, 1], [b.x1, b.z0, -1, 1], [b.x0, b.z1, 1, -1], [b.x1, b.z1, -1, -1]]) {
      can(cxa + sx * 1.1, cza - sz * 0.45, b.y, [0, sz]); can(cxa - sx * 0.45, cza + sz * 1.1, b.y, [sx, 0]);
    }
    for (const b of bays) for (const xx of [b.x0 + 1.1, b.x1 - 1.1]) { can(xx, pz0 + 0.45, 0.2, [0, -1]); can(xx, pz1 - 0.45, 0.2, [0, 1]); }
    // what must be reached: the open melt, every metre (not under a bay). (Worked out once: which points each place reaches, a grid of
    // where the bays are; then the places taken one by one)
    const GB = new Uint8Array(Math.ceil(W) * 200), gi = (x, z) => Math.floor(z) * Math.ceil(W) + Math.floor(x);
    for (const b of bays) for (let z = Math.floor(b.z0); z < Math.ceil(b.z1); z++) for (let x = Math.floor(b.x0); x < Math.ceil(b.x1); x++) if (z >= 0 && z < 200) GB[gi(x, z)] = 1;
    const inBay = (x, z) => x >= 0 && z >= 0 && z < 200 && x < W && GB[gi(x, z)] === 1 && bays.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
    const pts = [];
    for (let z = pz0 + 0.5; z < pz1; z += 1) for (let x = 0.5; x < W; x += 1) if (!inBay(x, z)) pts.push([x, z]);
    // (the walk: straight where the line stays in the melt - its middle and quarter points not under a bay - else along the streets, x then z)
    const reach = (c, p) => { const dx = p[0] - c.x, dz = p[1] - c.z; if (dx * dx + dz * dz > 100) return false; if (![0.25, 0.5, 0.75].some((t) => inBay(c.x + dx * t, c.z + dz * t))) return true; return Math.abs(dx) + Math.abs(dz) <= 10; };
    const cov = cand.map((c) => { const L = []; pts.forEach((p, i) => { if (Math.abs(p[0] - c.x) <= 10 && Math.abs(p[1] - c.z) <= 10 && reach(c, p)) L.push(i); }); return L; });
    const done = new Uint8Array(pts.length), used = new Uint8Array(cand.length);
    let left = pts.length;
    for (;;) {
      let best = -1, bn = 0;
      for (let i = 0; i < cand.length; i++) { if (used[i]) continue; let n = 0; for (const k of cov[i]) if (!done[k]) n++; if (n > bn) { bn = n; best = i; } }
      if (best < 0 || bn < 3) break;
      used[best] = 1; for (const k of cov[best]) if (!done[k]) { done[k] = 1; left--; }
      const c = cand[best];
      const { x, z, y1, dir } = c;
      w.ladders.push({ x, z, y0: MY, y1, dir });
      const fx = x + dir[0] * 0.38, fz = z + dir[1] * 0.38, ax = dir[0] ? 0 : 1, az = dir[0] ? 1 : 0;
      for (const sd of [-0.28, 0.28]) vb(fx + ax * sd - 0.035, MY - 0.2, fz + az * sd - 0.035, fx + ax * sd + 0.035, y1 + 1.0, fz + az * sd + 0.035);
      for (let y = MY + 0.3; y < y1 + 0.95; y += 0.3) vb(fx - ax * 0.28 - dir[0] * 0.02, y, fz - az * 0.28 - dir[1] * 0.02, fx + ax * 0.28 + dir[0] * 0.02, y + 0.035, fz + az * 0.28 + dir[1] * 0.02);
      for (const by of [MY + 1.6, y1 - 0.6]) for (const sd of [-0.28, 0.28]) vb(fx + ax * sd - 0.03 * ax, by, fz + az * sd - 0.03 * az, fx + ax * sd + 0.03 * ax + dir[0] * 0.08, by + 0.06, fz + az * sd + 0.03 * az + dir[1] * 0.08);
    }
    w.meltCover = { left, of: pts.length };   // (for the tools: what of the melt is farther than 10 m from a ladder)
  }
  // a small smelter on a bay: a brick stack with a glowing mouth and its chimney up into the dark
  function smelter(w, rng, x, z, y) {
    w.solid('block', x, y, z, x + 3.2, y + 3.4, z + 3.2, { uv: 2 });
    if (!P().put(w, 'furnacemouth', x + 1.6, y + 0.3, z + 3.2, 0, 1, { sx: 1.25, sy: 1.2, sz: 1.1 })) w.visual('glow', x + 1.0, y + 0.4, z + 3.2, x + 2.2, y + 1.5, z + 3.24, { uv: 1, grad: false, tint: [1, 0.45, 0.1] });
    { const c = w.addCollider(x + 0.8, y + 0.3, z + 3.2, x + 2.4, y + 1.6, z + 3.55, { surf: 'metal' }); c.vis = true; }   // (its doors stand out)
    if (F.ironBands) { F.ironBands(w, x, z, x + 3.2, z + 3.2, [y + 2.3], y, y + 3.4); F.ironBands(w, x + 0.9, z + 0.9, x + 2.3, z + 2.3, [y + 5, y + 7.6].filter((v) => v < HT - 0.5), y + 3.4, HT); }
    w.solid('block', x + 0.9, y + 3.4, z + 0.9, x + 2.3, HT, z + 2.3, { uv: 2 });
    // (the light stands out before the doors, where it lights the bay; its flame (fp) burns low in the mouth, on the fire's floor between
    // the fire and the grate - behind the doors' box, out of reach, so it burns no one: no w.fireSpots column)
    w.addLight(x + 1.6, y + 1.2, z + 4, { flame: 0.6, intensity: 14, range: 13, color: '#ff7a30', prio: 0.9, fp: new THREE.Vector3(x + 1.6, y + 0.42, z + 3.3) });
  }
  // a moving plate: (x0..x1, z0..z1) at y, travelling (dx, dy, dz) and back, stopping at each end; carries what stands on it
  function mover(w, x0, z0, x1, z1, y, dx, dy, dz, rng) {
    // (its collider is filed in the spatial hash over its whole travel, then set to where it is)
    const col = w.addCollider(Math.min(x0, x0 + dx), y - 0.35, Math.min(z0, z0 + dz), Math.max(x1, x1 + dx), y + Math.max(0, dy), Math.max(z1, z1 + dz), { surf: 'metal' });
    col.x0 = x0; col.x1 = x1; col.z0 = z0; col.z1 = z1; col.y0 = y - 0.35; col.y1 = y;
    col.navIgnore = true; col.noFire = true; col.tag = 'bridge';
    const m = { col, x0, z0, x1, z1, y, dx, dy, dz, ox: 0, oy: 0, oz: 0, t: rng.range(0, 10), period: dy ? 9 : 7.5, mesh: null };
    w.movers.push(m);
    w.deferred.push((grp) => {
      const g = new THREE.Group();
      const plate = new THREE.Mesh(PG().box, w.mats.iron); plate.scale.set(x1 - x0, 0.35, z1 - z0); plate.position.y = -0.175; g.add(plate);
      const rim = new THREE.Mesh(PG().box, new THREE.MeshStandardMaterial({ color: 0x2a1a10, emissive: (w.blue && G.Blue ? G.Blue.light(0xff6a20) : 0xff6a20), emissiveIntensity: 0.8 })); rim.scale.set(x1 - x0 + 0.06, 0.06, z1 - z0 + 0.06); rim.position.y = -0.33; g.add(rim);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const ch = new THREE.Mesh(PG().cyl8, w.mats.iron); ch.scale.set(0.06, dy ? 30 : 0.6, 0.06); ch.position.set(sx * ((x1 - x0) / 2 - 0.2), dy ? 15 : 0.3, sz * ((z1 - z0) / 2 - 0.2)); g.add(ch); }
      g.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); grp.add(g); m.mesh = g;
    });
    // its rail / its shaft (visual)
    if (!dy) w.visual('iron', Math.min(x0, x0 + dx) + (x1 - x0) / 2 - 0.1, y - 0.6, Math.min(z0, z0 + dz) + (z1 - z0) / 2 - 0.1, Math.max(x1, x1 + dx) - (x1 - x0) / 2 + 0.1, y - 0.45, Math.max(z1, z1 + dz) - (z1 - z0) / 2 + 0.1, { uv: 1 });
    return m;
  }
  // the machines at work: the movers' ping-pong (a stop at each end), the belts
  const ease = (k) => k * k * (3 - 2 * k);
  F.tickMovers = function (w, dt) {
    const Pl = G.player, hw = Pl ? Pl.hw : 0.3;
    for (const m of w.movers) {
      m.t += dt;
      const ph = (m.t / m.period) % 1, k = ph < 0.2 ? 0 : ph < 0.5 ? ease((ph - 0.2) / 0.3) : ph < 0.7 ? 1 : ease(1 - (ph - 0.7) / 0.3);
      const nx = m.dx * k, ny = m.dy * k, nz = m.dz * k, ddx = nx - m.ox, ddy = ny - m.oy, ddz = nz - m.oz;
      if (!ddx && !ddy && !ddz) continue;
      const c = m.col, top0 = c.y1;
      const on = (p, r) => p.x > c.x0 - r && p.x < c.x1 + r && p.z > c.z0 - r && p.z < c.z1 + r && Math.abs(p.y - top0) < 0.2;
      // (a lift takes up whoever any of it bears: only half on it, it rose through their feet)
      const ride = Pl && !Pl.dead && Pl.grounded && on(Pl.pos, ddy ? hw - 0.02 : hw * 0.6);
      const foes = G.enemies.list.filter((e) => e.alive && !e._rep && !e.def.flyer && on(e.pos, 0)); // (its centre on the plate: one beside it stands on the bay, and was carried off out over the melt)
      c.x0 = m.x0 + nx; c.x1 = m.x1 + nx; c.z0 = m.z0 + nz; c.z1 = m.z1 + nz; c.y0 = m.y - 0.35 + ny; c.y1 = m.y + ny;
      m.ox = nx; m.oy = ny; m.oz = nz;
      // (drawn a hair higher: docked, it lies in the bay's floor, and the two tops flickered through each other)
      if (m.mesh) m.mesh.position.set((m.x0 + m.x1) / 2 + nx, m.y + ny + 0.008, (m.z0 + m.z1) / 2 + nz);
      // (carried through the world's own movement, as a belt does: what stands on the bay by its stop - a furnace, a stack of bars - holds
      // you back, where the plate drew you into it and you were thrown out again to one side)
      if (ride) {
        Pl.pos.y = c.y1;
        if (ddx || ddz) { w.pp = true; try { w.moveBox(Pl.pos, V(ddx / dt, 0, ddz / dt), dt, hw, Pl.height, {}); } finally { w.pp = false; } }
      }
      for (const e of foes) { e.pos.x += ddx; e.pos.z += ddz; e.pos.y = c.y1; }
    }
    // the melt: a foe that is in it (thrown in, or fallen) is lost, its body laid out on the nearest ground by the edge, as one thrown
    // into the void (enemies.js); it cannot climb out
    if (w.melt) for (const e of G.enemies.list) {
      if (!e.alive || e._rep || e.boss || e.custom || (e.def && e.def.flyer) || e.pos.y > w.melt.y + 0.4 || e.pos.z < w.melt.z0 || e.pos.z > w.melt.z1) continue;
      if (w.floorBelow(e.pos.x, e.pos.y + 0.5, e.pos.z) > w.melt.y + 0.5) continue;
      const g = w.nearestGround(e.pos.x, 0, e.pos.z);
      if (g) { G.fx.smoke(e.pos.clone().setY(e.pos.y + 0.4), 8, 1, 0x1a1412, 0.8, 1); e.pos.copy(g); if (e.vel) e.vel.set(0, 0, 0); }
      e.hp = 0; G.combat.killEnemy(e, { src: 'fall' }, 0);
    }
    // belts: whoever stands on one is carried along it (through the world's own movement, so walls still stop you)
    if (Pl && !Pl.dead && Pl.grounded && w.belts) for (const b of w.belts) {
      if (Pl.pos.x > b.x0 && Pl.pos.x < b.x1 && Pl.pos.z > b.z0 && Pl.pos.z < b.z1 && Math.abs(Pl.pos.y - b.y) < 0.2) {
        w.pp = true; try { w.moveBox(Pl.pos, V(b.dx * b.sp, 0, b.dz * b.sp), dt, Pl.hw, Pl.height, { canStep: true }); } finally { w.pp = false; }
        break;
      }
    }
  };
  F.gen.foundry = genFoundry;
})();
