'use strict';
// バックルーム (backroom, met at any depth): the empty rooms behind the world. Yellow paper on every wall, damp carpet from wall to wall, a low
// ceiling of mineral board with square lamps let into it, and nobody. One storey, no doors: thin partitions on a 6 m lattice, cut from
// floor to ceiling where one goes through, thick masses of wall like closed boxes, square pillars. Parts of different make lie side by side:
// halls with nothing but pillars, small rooms, long lanes under one line of lamps, walls that only turn a corner and stop.
// The plan (BR.plan) is numbers only, drawn from the area's own dice: the same area is the same maze on every screen, and
// tests/backroom_check.js lays it out without a browser. Every cell of it can be reached by two ways or more (no bridge in its graph).
// The light is laid once, as the area is made (light() below): how much of the lamps each point of a floor, a wall or a board sees goes into
// its colour, so the rooms are dark but for what lies under a lamp that burns; a few real lights follow the player, for what moves.
// The failing lamps are told to the sound (w.hum). Nothing here is a device: no floor gives way, no light goes out for good.
// Also here: the merchant's hall, the rooms, the way to the guardian and its hall, and the lift, all in the same paper.
(function () {
  const BR = (G.Backroom = {});
  // a number from 0 to 1 by place (the field's dice are not thrown for looks)
  const hsh = (x, z, k) => { let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(z * 89) | 0, 668265263) ^ Math.imul((k | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

  // ================================================================ the plan
  // The lattice's lines run at 6i + 0.5, through the middles of the nav's metre cells: a thin wall takes one row of them and leaves its
  // neighbours free (between two cells, a foe would walk through it).
  const CELL = 6, OFF = 0.5, THIN = 0.15, PIL = 0.8;
  BR.CELL = CELL; BR.OFF = OFF; BR.NX = 16; BR.W = 96;
  BR.LAYOUTS = ['rooms', 'halls', 'lanes'];
  // how the zones of each layout are drawn: hall (pillars), rooms (small ones), hooks (walls that turn and stop), lanes (long passages)
  const MIX = { rooms: { rooms: 5, hooks: 3, hall: 1.5, lanes: 1 }, halls: { hall: 5, hooks: 2.5, rooms: 1.5, lanes: 0.6 }, lanes: { lanes: 4, rooms: 3, hall: 1.5, hooks: 1.5 } };
  // the lamps' share: [burning, failing, dead] - higher up, and in the deep
  BR.SHARE = { top: [0.58, 0.12, 0.30], deep: [0.38, 0.17, 0.45] };
  // o: { nz: rows of cells (15 .. 17), gates: the ways out's x, layout, deep, elite }. Gives { W, D, rects: what stands (x0, z0, x1, z1, t:
  // 'w' a wall, 'b' a mass, 'c' a pillar standing free, bare plaster; elsewhere 'p': a pier in the walls' paper), lamps: { x, z, s: 1 burning, 2 failing, 0 dead }, blk, vw, hw, NX, NZ, res }
  BR.plan = function (rng, o) {
    const NX = BR.NX, NZ = o.nz, W = BR.W, D = NZ * CELL, elite = !!o.elite;
    const lx = (i) => (i <= 0 ? 0 : i >= NX ? W : CELL * i + OFF), lz = (j) => (j <= 0 ? 0 : j >= NZ ? D : CELL * j + OFF);
    // vw[i * NZ + j]: the wall on the line x = lx(i) beside row j; hw[i * (NZ + 1) + j]: on z = lz(j) under column i. 0 none, 1 whole,
    // 2 open in its middle, 3 open at its low end, 4 open at its high end; vt / ht: half as thick as it is
    const vw = new Uint8Array((NX + 1) * NZ), hw = new Uint8Array(NX * (NZ + 1)), blk = new Uint8Array(NX * NZ);
    const vt = new Float32Array(vw.length).fill(THIN), ht = new Float32Array(hw.length).fill(THIN), pil = new Map();
    const GAP = { 2: [1.1, 4.9], 3: [-9, 3.9], 4: [2.1, 9] };
    // kept bare: the way in, before each gate, where the stall stands after the fight
    const res = [[W / 2 - 6, D - 10, W / 2 + 6, D], [W / 2 - 8, 9, W / 2 + 8, 15.4]];
    for (const g of o.gates) res.push([g - 6, 0, g + 6, 9]);
    const inRes = (x0, z0, x1, z1) => res.some((r) => x1 > r[0] + 0.2 && x0 < r[2] - 0.2 && z1 > r[1] + 0.2 && z0 < r[3] - 0.2);
    const cellRes = (i, j) => inRes(lx(i), lz(j), lx(i + 1), lz(j + 1));
    const setV = (i, j, s, t) => { if (i < 1 || i >= NX || j < 0 || j >= NZ) return; if (s && inRes(lx(i) - THIN, lz(j), lx(i) + THIN, lz(j + 1))) return; vw[i * NZ + j] = s; vt[i * NZ + j] = t || THIN; };
    const setH = (i, j, s, t) => { if (j < 1 || j >= NZ || i < 0 || i >= NX) return; if (s && inRes(lx(i), lz(j) - THIN, lx(i + 1), lz(j) + THIN)) return; hw[i * (NZ + 1) + j] = s; ht[i * (NZ + 1) + j] = t || THIN; };
    const gapS = () => rng.pick([2, 3, 4]);
    // ---- the zones: the ground cut in two again and again
    const zones = [], maxC = elite ? 7 : 6, minC = elite ? 4 : 3;
    (function split(i0, j0, i1, j1) {
      const w = i1 - i0, h = j1 - j0, big = Math.max(w, h);
      if (big <= maxC || big < 2 * minC) { zones.push({ i0, j0, i1, j1 }); return; }
      const alongX = w === h ? rng.chance(0.5) : w > h;
      if (alongX) { const m = rng.int(i0 + minC, i1 - minC); for (let j = j0; j < j1; j++) setV(m, j, rng.chance(elite ? 0.4 : 0.6) ? 1 : rng.chance(0.6) ? gapS() : 0); split(i0, j0, m, j1); split(m, j0, i1, j1); }
      else { const m = rng.int(j0 + minC, j1 - minC); for (let i = i0; i < i1; i++) setH(i, m, rng.chance(elite ? 0.4 : 0.6) ? 1 : rng.chance(0.6) ? gapS() : 0); split(i0, j0, i1, m); split(i0, m, i1, j1); }
    })(0, 0, NX, NZ);
    const mix = elite ? { hall: 6, hooks: 1.2 } : MIX[o.layout] || MIX.rooms, kinds = Object.keys(mix);
    for (const z of zones) z.t = rng.weighted(kinds, (k) => mix[k]);
    // (an elite's ground: at least half of the zones bare but for their pillars)
    if (elite) { let n = zones.filter((z) => z.t === 'hall').length; for (const z of zones) if (n * 2 < zones.length && z.t !== 'hall') { z.t = 'hall'; n++; } }
    const block = (i0, j0, w, h) => { for (let j = j0; j < j0 + h; j++) for (let i = i0; i < i0 + w; i++) if (i < 0 || j < 0 || i >= NX || j >= NZ || cellRes(i, j) || blk[j * NX + i]) return false; for (let j = j0; j < j0 + h; j++) for (let i = i0; i < i0 + w; i++) blk[j * NX + i] = 1; return true; };
    const FILL = {
      // nothing but pillars, one at every second crossing; now and then a mass of wall in the open
      hall(z) {
        const px = rng.int(0, 1), pz = rng.int(0, 1);
        for (let i = z.i0 + 1; i < z.i1; i++) for (let j = z.j0 + 1; j < z.j1; j++) if ((i - z.i0 + px) % 2 === 0 && (j - z.j0 + pz) % 2 === 0) { if (rng.chance(0.92) && !inRes(lx(i) - PIL, lz(j) - PIL, lx(i) + PIL, lz(j) + PIL)) pil.set(i * 100 + j, [i, j]); }
        if (rng.chance(elite ? 0.4 : 0.5)) { const a = rng.chance(0.5); block(rng.int(z.i0 + 1, z.i1 - 2), rng.int(z.j0 + 1, z.j1 - 2), a ? 2 : 1, a ? 1 : rng.int(1, 2)); }
      },
      // small rooms of one to three cells a side
      rooms(z) {
        (function cut(i0, j0, i1, j1) {
          const w = i1 - i0, h = j1 - j0; if (w * h <= rng.int(2, 5) && w <= 3 && h <= 3) return;
          if (w < 2 && h < 2) return;
          const s = () => (rng.chance(0.66) ? 1 : rng.chance(0.8) ? gapS() : 0);
          if (w > h || (w === h && rng.chance(0.5))) { const m = rng.int(i0 + 1, i1 - 1); for (let j = j0; j < j1; j++) setV(m, j, s()); cut(i0, j0, m, j1); cut(m, j0, i1, j1); }
          else { const m = rng.int(j0 + 1, j1 - 1); for (let i = i0; i < i1; i++) setH(i, m, s()); cut(i0, j0, i1, m); cut(i0, m, i1, j1); }
        })(z.i0, z.j0, z.i1, z.j1);
      },
      // walls that run a way from a crossing, turn, and stop short
      hooks(z) {
        const thick = rng.chance(0.4) ? 0.6 : THIN;
        for (let i = z.i0 + 1; i < z.i1; i += 2) for (let j = z.j0 + 1; j < z.j1; j += 2) {
          if (rng.chance(0.12)) continue;
          const a = rng.int(0, 3), n = rng.chance(0.75) ? 2 : 1, t = rng.chance(0.3) ? thick : THIN;
          for (let k = 0; k < n; k++) {
            const d = (a + k) % 4, L = rng.int(1, 2), stub = rng.chance(0.5);
            for (let q = 0; q < L; q++) {
              const last = q === L - 1 && stub;
              if (d === 0) setH(i + q, j, last ? 4 : 1, t); else if (d === 2) setH(i - 1 - q, j, last ? 3 : 1, t);
              else if (d === 1) setV(i, j + q, last ? 4 : 1, t); else setV(i, j - 1 - q, last ? 3 : 1, t);
            }
          }
        }
      },
      // long lanes of one or two cells, side by side, cut through here and there
      lanes(z) {
        const alongX = z.i1 - z.i0 === z.j1 - z.j0 ? rng.chance(0.5) : z.i1 - z.i0 > z.j1 - z.j0, n = alongX ? z.j1 - z.j0 : z.i1 - z.i0, L = alongX ? z.i1 - z.i0 : z.j1 - z.j0;
        z.ax = alongX ? 'x' : 'z';
        for (let k = rng.int(1, 2); k < n; k += rng.chance(0.6) ? 1 : 2) { const g = rng.int(0, 3); for (let q = 0; q < L; q++) { const s = (q + g) % 4 === 0 ? gapS() : rng.chance(0.86) ? 1 : 0; if (alongX) setH(z.i0 + q, z.j0 + k, s); else setV(z.i0 + k, z.j0 + q, s); } }
      },
    };
    for (const z of zones) FILL[z.t](z);
    // ---- the long passages: one cell wide, from side to side of the ground, walled on both sides, one line of lamps down it
    const runs = [], nRun = elite ? 0 : o.layout === 'lanes' ? 2 : o.layout === 'rooms' ? 1 : rng.chance(0.4) ? 1 : 0;
    for (let q = 0; q < nRun; q++) {
      const alongX = nRun > 1 ? q === 0 : rng.chance(0.5);
      if (alongX) { const j = rng.int(3, NZ - 4), a = rng.int(0, 2), b = NX - rng.int(0, 2), g = rng.int(0, 3); runs.push({ ax: 'x', at: j, a, b }); for (let i = a; i < b; i++) { blk[j * NX + i] = 0; setV(i + 1, j, 0); setH(i, j, (i + g) % 4 === 0 ? gapS() : 1); setH(i, j + 1, (i + g) % 4 === 2 ? gapS() : 1); for (const jj of [j, j + 1]) pil.delete(i * 100 + jj); } }
      else { const i = rng.pick([1, 2, 4, 5, 10, 11, 13, 14]), a = rng.int(2, 3), b = NZ - rng.int(1, 2), g = rng.int(0, 3); runs.push({ ax: 'z', at: i, a, b }); for (let j = a; j < b; j++) { blk[j * NX + i] = 0; setH(i, j + 1, 0); setV(i, j, (j + g) % 4 === 0 ? gapS() : 1); setV(i + 1, j, (j + g) % 4 === 2 ? gapS() : 1); for (const ii of [i, i + 1]) pil.delete(ii * 100 + j); } }
    }
    // (where two cross, both run on)
    if (runs.length === 2) { const j = runs[0].at, i = runs[1].at; setH(i, j, 0); setH(i, j + 1, 0); setV(i, j, 0); setV(i + 1, j, 0); }
    const inRun = (i, j) => runs.some((r) => (r.ax === 'x' ? r.at === j && i >= r.a && i < r.b : r.at === i && j >= r.a && j < r.b));
    // ---- the masses: boxes of wall a cell or more across, closed on every side
    { let n = elite ? rng.int(1, 2) : rng.int(3, 5);
      for (let t = 0; t < 60 && n > 0; t++) { const i = rng.int(0, NX - 1), j = rng.int(1, NZ - 3), q = rng.next(), w = q < 0.45 ? 1 : q < 0.7 ? 2 : q < 0.92 ? 1 : 2, h = q < 0.45 ? 1 : q < 0.7 ? 1 : 2; let ok = true; for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) if (inRun(a, b)) ok = false; if (ok && block(i, j, w, h)) n--; } }
    // ---- the ways: every cell joined to every other, and by two ways or more
    const N = NX * NZ, id = (i, j) => j * NX + i;
    const passV = (i, j) => i > 0 && i < NX && vw[i * NZ + j] !== 1 && !blk[id(i - 1, j)] && !blk[id(i, j)];
    const passH = (i, j) => j > 0 && j < NZ && hw[i * (NZ + 1) + j] !== 1 && !blk[id(i, j - 1)] && !blk[id(i, j)];
    const nbr = (c, f) => { const i = c % NX, j = (c / NX) | 0; if (passV(i, j)) f(c - 1); if (passV(i + 1, j)) f(c + 1); if (passH(i, j)) f(c - NX); if (passH(i, j + 1)) f(c + NX); };
    const flood = (c0, no) => { const seen = new Uint8Array(N), Q = [c0]; seen[c0] = 1; for (let h = 0; h < Q.length; h++) { const c = Q[h]; nbr(c, (d) => { if (!seen[d] && !(no && ((no[0] === c && no[1] === d) || (no[0] === d && no[1] === c)))) { seen[d] = 1; Q.push(d); } }); } return { seen, n: Q.length, Q }; };
    // the whole walls between a set of cells and the rest (what may be opened to join them)
    const between = (seen) => { const out = []; for (let c = 0; c < N; c++) { if (!seen[c] || blk[c]) continue; const i = c % NX, j = (c / NX) | 0; if (i > 0 && !seen[c - 1] && !blk[c - 1]) out.push(['v', i, j]); if (i < NX - 1 && !seen[c + 1] && !blk[c + 1]) out.push(['v', i + 1, j]); if (j > 0 && !seen[c - NX] && !blk[c - NX]) out.push(['h', i, j]); if (j < NZ - 1 && !seen[c + NX] && !blk[c + NX]) out.push(['h', i, j + 1]); } return out.filter(([k, i, j]) => (k === 'v' ? vw[i * NZ + j] : hw[i * (NZ + 1) + j]) === 1); };
    const open = ([k, i, j]) => { const s = rng.chance(0.7) ? gapS() : 0; if (k === 'v') { vw[i * NZ + j] = s; vt[i * NZ + j] = THIN; } else { hw[i * (NZ + 1) + j] = s; ht[i * (NZ + 1) + j] = THIN; } };
    const start = id(Math.floor((W / 2 - OFF) / CELL), NZ - 1);
    // (what the masses shut in with no wall to open is a mass too)
    for (let t = 0; t < 400; t++) {
      const f = flood(start); let c = -1; for (let k = 0; k < N; k++) if (!blk[k] && !f.seen[k]) { c = k; break; }
      if (c < 0) break;
      const L = between(f.seen); if (L.length) { open(rng.pick(L)); continue; }
      for (const k of flood(c).Q) blk[k] = 1;
    }
    // (a passage whose closing would cut the ground in two: another is opened from the part it holds)
    const bridges = () => {
      const num = new Int32Array(N).fill(-1), low = new Int32Array(N), out = []; let t = 0;
      const st = [[start, -1, null, 0]]; num[start] = low[start] = t++;
      while (st.length) {
        const f = st[st.length - 1]; if (!f[2]) { f[2] = []; nbr(f[0], (d) => f[2].push(d)); }
        if (f[3] < f[2].length) { const d = f[2][f[3]++]; if (d === f[1]) continue; if (num[d] < 0) { num[d] = low[d] = t++; st.push([d, f[0], null, 0]); } else low[f[0]] = Math.min(low[f[0]], num[d]); }
        else { st.pop(); if (f[1] >= 0) { low[f[1]] = Math.min(low[f[1]], low[f[0]]); if (low[f[0]] > num[f[1]]) out.push([f[1], f[0]]); } }
      }
      return out;
    };
    for (let t = 0; t < 300; t++) {
      const B = bridges(); if (!B.length) break;
      const b = B[0], f = flood(b[1], b), L = between(f.seen).filter(([k, i, j]) => { const c = id(i, j), d = k === 'v' ? c - 1 : c - NX; return !((c === b[0] && d === b[1]) || (c === b[1] && d === b[0])); });
      if (L.length) { open(rng.pick(L)); continue; }
      // (nothing to open but the masses round it: one of them goes)
      const M = []; for (const c of f.Q) { const i = c % NX, j = (c / NX) | 0; for (const [a, e] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) if (a >= 0 && e >= 0 && a < NX && e < NZ && blk[id(a, e)]) M.push([id(a, e), c]); }
      if (M.length) { const [m, c] = rng.pick(M); blk[m] = 0; const i = m % NX, j = (m / NX) | 0; for (const [k, a, e, d] of [['v', i, j, m - 1], ['v', i + 1, j, m + 1], ['h', i, j, m - NX], ['h', i, j + 1, m + NX]]) { if (k === 'v' ? a < 1 || a >= NX : e < 1 || e >= NZ) continue; if (d === c || !f.seen[d]) { if (k === 'v') vw[a * NZ + e] = 0; else hw[a * (NZ + 1) + e] = 0; } } continue; }
      // (nor a mass: the short part is filled in)
      if (f.n < N / 4) for (const c of f.Q) blk[c] = 1; else break;
    }
    // (an opening beside a crossing where something thick stands is moved to the middle of its cell: 2 m and more stay clear)
    { const thickAt = (i, j) => pil.has(i * 100 + j) || [[vw, vt, i * NZ + j, i > 0 && i < NX && j < NZ], [vw, vt, i * NZ + j - 1, i > 0 && i < NX && j > 0], [hw, ht, i * (NZ + 1) + j, i < NX && j > 0 && j < NZ], [hw, ht, (i - 1) * (NZ + 1) + j, i > 0 && j > 0 && j < NZ]].some(([a, t, k, ok]) => ok && a[k] && t[k] > 0.2);
      for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) {
        if (i > 0 && i < NX && j < NZ) { const k = i * NZ + j, s = vw[k]; if ((s === 3 && thickAt(i, j)) || (s === 4 && (j === NZ - 1 || thickAt(i, j + 1)))) vw[k] = 2; }
        if (j > 0 && j < NZ && i < NX) { const k = i * (NZ + 1) + j, s = hw[k]; if ((s === 3 && thickAt(i, j)) || (s === 4 && (i === NX - 1 || thickAt(i + 1, j)))) hw[k] = 2; }
      } }
    // ---- what stands, as boxes
    const rects = [], put = (x0, z0, x1, z1, t) => { x0 = Math.max(0, x0); z0 = Math.max(0, z0); x1 = Math.min(W, x1); z1 = Math.min(D, z1); if (x1 - x0 > 0.05 && z1 - z0 > 0.05) rects.push({ x0, z0, x1, z1, t }); };
    // (one line of the lattice: the solid lengths of its cells, joined where they meet and are as thick)
    const line = (n, get, thick, lo, hi, emit) => {
      let cur = null; const flush = () => { if (cur && cur[1] - cur[0] > 0.12) emit(cur[0], cur[1], cur[2]); cur = null; };
      for (let q = 0; q < n; q++) {
        const s = get(q), th = thick(q), a = lo(q), b = hi(q), base = q * CELL + OFF; if (!s) { flush(); continue; }
        const part = (p0, p1) => { p0 = Math.max(a, p0); p1 = Math.min(b, p1); if (p1 - p0 < 0.12) return; if (cur && Math.abs(cur[1] - p0) < 0.01 && cur[2] === th) cur[1] = p1; else { flush(); cur = [p0, p1, th]; } };
        if (s === 1) part(a, b); else { const g = GAP[s]; part(a, base + g[0]); part(base + g[1], b); }
      }
      flush();
    };
    const cap = (v, k) => (Math.abs(((v - OFF) % CELL + CELL) % CELL) < 0.01 ? k * THIN : 0);   // (an end on a crossing runs on to the far face of what crosses it)
    for (let i = 1; i < NX; i++) line(NZ, (j) => (blk[id(i - 1, j)] && blk[id(i, j)] ? 0 : vw[i * NZ + j]), (j) => vt[i * NZ + j], lz, (j) => lz(j + 1), (a, b, t) => put(lx(i) - t, a + cap(a, -1), lx(i) + t, b + cap(b, 1), 'w'));
    for (let j = 1; j < NZ; j++) line(NX, (i) => (blk[id(i, j - 1)] && blk[id(i, j)] ? 0 : hw[i * (NZ + 1) + j]), (i) => ht[i * (NZ + 1) + j], lx, (i) => lx(i + 1), (a, b, t) => put(a + cap(a, -1), lz(j) - t, b + cap(b, 1), lz(j) + t, 'w'));
    { const done = new Uint8Array(N); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { if (!blk[id(i, j)] || done[id(i, j)]) continue; let w = 1; while (i + w < NX && blk[id(i + w, j)] && !done[id(i + w, j)]) w++; let h = 1; for (; j + h < NZ; h++) { let ok = true; for (let q = 0; q < w; q++) if (!blk[id(i + q, j + h)] || done[id(i + q, j + h)]) ok = false; if (!ok) break; } for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) done[id(i + a, j + b)] = 1; put(lx(i) - THIN, lz(j) - THIN, lx(i + w) + THIN, lz(j + h) + THIN, 'b'); } }
    for (const [i, j] of pil.values()) { const x = lx(i), z = lz(j), c = [id(i - 1, j - 1), id(i, j - 1), id(i - 1, j), id(i, j)]; if (c.every((q) => blk[q])) continue; put(x - PIL, z - PIL, x + PIL, z + PIL, 'c'); }
    // ---- the lamps: over the middles of cells
    const lampAt = new Int32Array(N).fill(-1), lamps = [], ccx = (i) => CELL * i + OFF + CELL / 2, ccz = (j) => CELL * j + OFF + CELL / 2;
    const lamp = (i, j) => { const c = id(i, j); if (blk[c] || lampAt[c] >= 0) return; lampAt[c] = lamps.length; lamps.push({ x: ccx(i), z: ccz(j), s: 1, i, j }); };
    for (const r of runs) for (let q = r.a, k = 0; q < r.b; q++, k++) { if (r.ax === 'x') lamp(q, r.at); else lamp(r.at, q); }
    for (const z of zones) {
      const px = rng.int(0, 1), pz = rng.int(0, 1), rowX = rng.chance(0.5);
      for (let j = z.j0; j < z.j1; j++) for (let i = z.i0; i < z.i1; i++) {
        if (inRun(i, j)) continue;
        const a = (i + px) % 2 === 0, b = (j + pz) % 2 === 0;
        // (a hall: one over every cell; the rest: rows of them, a row to every second cell; under the elites' high ceiling half of that)
        if (elite ? (z.t === 'hall' ? (rowX ? b : a) : a && b) : z.t === 'hall' || (rowX ? b : a)) lamp(i, j);
      }
    }
    for (const [x, z] of [[W / 2, D - 2], [W / 2, 2], ...o.gates.map((g) => [g, 2])]) lamp(Math.max(0, Math.floor((x - OFF) / CELL)), Math.max(0, Math.floor((z - OFF) / CELL)));
    const sees = (x0, z0, x1, z1) => { for (const r of rects) if (BR.cross(x0, z0, x1, z1, r.x0, r.z0, r.x1, r.z1)) return false; return true; };
    // (no cell without a lamp in sight close by)
    const seen = Array.from({ length: N }, () => []);
    const look = (L, k) => { const li = L.i, lj = L.j; for (let j = Math.max(0, lj - 2); j <= Math.min(NZ - 1, lj + 2); j++) for (let i = Math.max(0, li - 2); i <= Math.min(NX - 1, li + 2); i++) { const c = id(i, j); if (blk[c] || Math.abs(i - li) + Math.abs(j - lj) > 3) continue; if (sees(L.x, L.z, ccx(i), ccz(j))) seen[c].push(k); } };
    lamps.forEach(look);
    for (let c = 0; c < N; c++) if (!blk[c] && !seen[c].some((k) => Math.abs(lamps[k].i - (c % NX)) + Math.abs(lamps[k].j - ((c / NX) | 0)) <= 2)) { lamp(c % NX, (c / NX) | 0); look(lamps[lamps.length - 1], lamps.length - 1); }
    // ---- which burn: never three dead ones in a row, and in every cell some lamp that burns in sight
    const [pOn, pBad, pOff] = BR.SHARE[o.deep ? 'deep' : 'top'], n = lamps.length, ord = rng.shuffle(lamps.map((_, k) => k)); void pOn;
    const keep = new Set(); for (const [x, z] of [[W / 2, D - 2], ...o.gates.map((g) => [g, 2])]) { const k = lampAt[id(Math.max(0, Math.floor((x - OFF) / CELL)), Math.max(0, Math.floor((z - OFF) / CELL)))]; if (k >= 0) keep.add(k); }
    const next = (L, di, dj) => { for (let q = 1; q <= 2; q++) { const i = L.i + di * q, j = L.j + dj * q; if (i < 0 || j < 0 || i >= NX || j >= NZ) return null; const k = lampAt[id(i, j)]; if (k >= 0) return lamps[k]; } return null; };
    const rowOk = (L) => { for (const [a, b] of [[1, 0], [0, 1]]) { let m = 1; for (const s of [1, -1]) { let q = next(L, a * s, b * s); while (q && q.s === 0) { m++; q = next(q, a * s, b * s); } } if (m > 2) return false; } return true; };
    const lit = new Int16Array(N), byLamp = lamps.map(() => []); for (let c = 0; c < N; c++) { lit[c] = seen[c].length; for (const k of seen[c]) byLamp[k].push(c); }
    let off = Math.round(n * pOff), bad = Math.round(n * pBad);
    for (const k of ord) { if (off <= 0) break; const L = lamps[k]; if (keep.has(k)) continue; if (byLamp[k].some((c) => lit[c] <= 1) || !rowOk(L)) continue; L.s = 0; off--; for (const c of byLamp[k]) lit[c]--; }
    for (const k of ord) { if (bad <= 0) break; const L = lamps[k]; if (keep.has(k) || L.s !== 1) continue; L.s = 2; bad--; }
    return { W, D, NX, NZ, rects, lamps, blk, vw, hw, vt, ht, res, zones, runs, lx, lz, pass: (c) => { const out = []; nbr(c, (d) => out.push(d)); return out; }, start, bridges };
  };
  // does the way from (ax, az) to (bx, bz) pass through the box?
  BR.cross = (ax, az, bx, bz, x0, z0, x1, z1) => {
    const e = 0.004, dx = bx - ax, dz = bz - az; let t0 = 0, t1 = 1; x0 += e; z0 += e; x1 -= e; z1 -= e;
    if (dx > 1e-9 || dx < -1e-9) { let a = (x0 - ax) / dx, b = (x1 - ax) / dx; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; } else if (ax <= x0 || ax >= x1) return false;
    if (dz > 1e-9 || dz < -1e-9) { let a = (z0 - az) / dz, b = (z1 - az) / dz; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; } else if (az <= z0 || az >= z1) return false;
    return t0 < t1;
  };

  // ================================================================ faces and light (numbers only: no scene, checked by the same test)
  // S: { regs: the floor, boxes of it that touch; rects: what stands on it (as the plan's); H: the ceiling over the floor; lamps; open:
  // edges left undrawn (a doorway another shell goes on from); over: edges drawn from y up only (a wall over a doorway: its face's t is
  // 'o'); occl: what stops the light only (a closed shutter); ox, oz: where the
  // ceiling's grid and the light's squares are counted from; I: the lamps' strength; fill: light on every wall's face alike }
  const QS = 0.75;   // the floor's squares: eight to a cell of the lattice, their lines on the walls' middles
  // the wall faces round the free floor: { ax: 'x' faces along +-x, 'z' along +-z; at; a, b; n; t: whose face; ea, eb: how it ends (1 the
  // wall turns away, -1 it runs into another, 0 it goes on as another make) }
  BR.faces = function (S) {
    const xs = [], zs = [], up = (a) => { a.sort((p, q) => p - q); const o = []; for (const v of a) if (!o.length || v - o[o.length - 1] > 0.004) o.push(v); return o; };
    for (const r of S.regs) { xs.push(r.x0, r.x1); zs.push(r.z0, r.z1); }
    for (const r of S.rects) { xs.push(r.x0, r.x1); zs.push(r.z0, r.z1); }
    // (a doorway's edges cut the walls it stands in, inside the ground)
    { const lo = (A) => Math.min(...A), hi = (A) => Math.max(...A), a = lo(xs), b = hi(xs), c = lo(zs), d = hi(zs); for (const r of (S.open || []).concat(S.over || [])) { for (const x of [r.x0, r.x1]) if (x > a && x < b) xs.push(x); for (const z of [r.z0, r.z1]) if (z > c && z < d) zs.push(z); } }
    const X = up(xs), Z = up(zs), nx = X.length - 1, nz = Z.length - 1, own = new Int32Array(nx * nz).fill(-2);
    const ix = (A, v) => { let lo = 0, hi = A.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (A[m] < v - 0.004) lo = m + 1; else hi = m; } return lo; };
    const fill = (r, v, over) => { const a = ix(X, r.x0), b = ix(X, r.x1), c = ix(Z, r.z0), d = ix(Z, r.z1); for (let j = c; j < d; j++) for (let i = a; i < b; i++) if (over || own[j * nx + i] === -2) own[j * nx + i] = v; };
    for (const r of S.regs) fill(r, -1, true);
    S.rects.forEach((r, k) => { const a = ix(X, r.x0), b = ix(X, r.x1), c = ix(Z, r.z0), d = ix(Z, r.z1); for (let j = c; j < d; j++) for (let i = a; i < b; i++) if (own[j * nx + i] === -1) own[j * nx + i] = k; });
    const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? -2 : own[j * nx + i]), kind = (o) => (o < 0 ? 'w' : S.rects[o].t), out = [];
    const inside = (L, x, z) => (L || []).find((r) => x > r.x0 - 0.02 && x < r.x1 + 0.02 && z > r.z0 - 0.02 && z < r.z1 + 0.02);
    // (get(l, m): the cell on the low side of line l at step m; hi: on its high side)
    const scan = (ax, L, M, lo, hi) => {
      for (let l = 0; l < L.length; l++) {
        let cur = null;
        const flush = (m) => { if (!cur) return; cur.b = M[m]; const n = cur.n, F = n > 0 ? hi : lo, B = n > 0 ? lo : hi; const end = (mm) => (mm >= 0 && mm < M.length - 1 ? (B(l, mm) === -1 ? 1 : F(l, mm) !== -1 ? -1 : 0) : -1); cur.ea = end(cur.m0 - 1); cur.eb = end(m); delete cur.m0; out.push(cur); cur = null; };
        for (let m = 0; m < M.length - 1; m++) {
          const p = lo(l, m), q = hi(l, m); let n = 0, t = 'w'; if (p === -1 && q !== -1) { n = -1; t = kind(q); } else if (q === -1 && p !== -1) { n = 1; t = kind(p); }
          const c = (M[m] + M[m + 1]) / 2, px = ax === 'x' ? L[l] : c, pz = ax === 'x' ? c : L[l]; if (n && inside(S.open, px, pz)) n = 0;
          const ov = n ? inside(S.over, px, pz) : null; if (ov) t = 'o';
          if (cur && (cur.n !== n || cur.t !== t)) flush(m);
          if (n && !cur) { cur = { ax, at: L[l], a: M[m], n, t, m0: m }; if (ov) cur.y = ov.y; }
        }
        flush(M.length - 1);
      }
    };
    scan('x', X, Z, (l, m) => at(l - 1, m), (l, m) => at(l, m)); scan('z', Z, X, (l, m) => at(m, l - 1), (l, m) => at(m, l));
    return out;
  };
  // how the lamps' light lies: { quads (x0, z0, x1, z1, four of f, four of b), n, faces (each with us, f[row][col], b[col]), ys, at(x, z) }
  // f: what comes straight from the lamps (1 under one alone), b: what the rooms throw back, spread round corners
  BR.light = function (S) {
    const H = S.H, H2 = H * H, R = Math.min(2.6 * H, 34), I = S.I || 1, FILL = S.fill || 0, ox = S.ox ?? OFF, oz = S.oz ?? OFF, rects = S.rects.concat(S.occl || []);
    let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9; for (const r of S.regs) { bx0 = Math.min(bx0, r.x0); bz0 = Math.min(bz0, r.z0); bx1 = Math.max(bx1, r.x1); bz1 = Math.max(bz1, r.z1); }
    // ---- what is solid, by tenths of a metre
    const K = 10, gw = Math.ceil((bx1 - bx0) * K), gh = Math.ceil((bz1 - bz0) * K), sol = new Uint8Array(gw * gh).fill(1);
    const paint = (r, v) => { const a = Math.max(0, Math.round((r.x0 - bx0) * K)), b = Math.min(gw, Math.round((r.x1 - bx0) * K)), c = Math.max(0, Math.round((r.z0 - bz0) * K)), d = Math.min(gh, Math.round((r.z1 - bz0) * K)); for (let j = c; j < d; j++) sol.fill(v, j * gw + a, j * gw + b); };
    for (const r of S.regs) paint(r, 0); for (const r of S.rects) paint(r, 1);
    const solid = (x, z) => { const a = Math.floor((x - bx0) * K), b = Math.floor((z - bz0) * K); return a < 0 || b < 0 || a >= gw || b >= gh || sol[b * gw + a] === 1; };
    const clear = (x, z) => !solid(x - 0.04, z - 0.04) && !solid(x + 0.04, z - 0.04) && !solid(x - 0.04, z + 0.04) && !solid(x + 0.04, z + 0.04);
    // the free place in a square nearest to (x, z), or null
    const near = (x, z, x0, z0, x1, z1) => { let best = null, bd = 1e9; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const px = x0 + 0.06 + (x1 - x0 - 0.12) * i / 4, pz = z0 + 0.06 + (z1 - z0 - 0.12) * j / 4, d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd && clear(px, pz)) { bd = d; best = [px, pz]; } } return best; };
    // (a strip of floor too narrow for that, a hand wide between a pier and a frame: any free tenth of a metre in the square)
    const sliver = (x0, z0, x1, z1) => { for (let b = Math.max(0, Math.floor((z0 - bz0) * K + 0.01)); b < Math.min(gh, Math.ceil((z1 - bz0) * K - 0.01)); b++) for (let a = Math.max(0, Math.floor((x0 - bx0) * K + 0.01)); a < Math.min(gw, Math.ceil((x1 - bx0) * K - 0.01)); a++) if (!sol[b * gw + a]) return [bx0 + (a + 0.5) / K, bz0 + (b + 0.5) / K]; return null; };
    // ---- the lamps that burn, each with what may stand in its way
    const lamps = S.lamps.filter((l) => l.s).map((l) => ({ x: l.x, z: l.z, g: (l.s === 2 ? 0.6 : 1) * I * (l.g || 1), rs: rects.filter((r) => r.x0 < l.x + R && r.x1 > l.x - R && r.z0 < l.z + R && r.z1 > l.z - R) }));
    // (a lamp is broad: seen from two of its corners, half in shadow where only one is)
    const vis = (l, x, z) => { let a = 1, b = 1; for (const r of l.rs) { if (a && BR.cross(x, z, l.x - 0.38, l.z - 0.34, r.x0, r.z0, r.x1, r.z1)) a = 0; if (b && BR.cross(x, z, l.x + 0.38, l.z + 0.34, r.x0, r.z0, r.x1, r.z1)) b = 0; if (!a && !b) return 0; } return (a + b) / 2; };
    // ---- the places where the light is worked out, by 4 m of ground
    const PX = [], PZ = [], PF = [], buck = new Map(), bk = (x, z) => Math.floor((x - bx0) / 4) * 1000 + Math.floor((z - bz0) / 4);
    const point = (x, z) => { const k = PX.length; PX.push(x); PZ.push(z); PF.push(0); const q = bk(x, z); let a = buck.get(q); if (!a) buck.set(q, (a = [])); a.push(k); return k; };
    const lines = (a, b, o) => { const L = [a]; for (let k = Math.floor((a - o) / QS) + 1; o + k * QS < b - 0.05; k++) if (o + k * QS > a + 0.05) L.push(o + k * QS); L.push(b); return L; };
    const shared = new Map(), sq = [];
    for (const r of S.regs) {
      const lx = lines(r.x0, r.x1, ox), lz = lines(r.z0, r.z1, oz);
      for (let j = 0; j < lz.length - 1; j++) for (let i = 0; i < lx.length - 1; i++) {
        const x0 = lx[i], x1 = lx[i + 1], z0 = lz[j], z1 = lz[j + 1], v = [0, 0, 0, 0], e = [0, 0, 0, 0]; let ok = true;
        const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
        for (let k = 0; k < 4 && ok; k++) {
          const [x, z] = c[k];
          if (clear(x, z)) { const q = Math.round(x * 100) * 100003 + Math.round(z * 100); let p = shared.get(q); if (p === undefined) shared.set(q, (p = point(x, z))); v[k] = p; }
          else { const p = near(x, z, x0, z0, x1, z1) || sliver(x0, z0, x1, z1); if (!p) { ok = false; break; } v[k] = point(p[0], p[1]); e[k] = 1; }
        }
        if (ok) sq.push([x0, z0, x1, z1, v, e]);
      }
    }
    // ---- the rooms' own squares for the light thrown back: one place in each, and which neighbours it is open to
    const nx = Math.ceil((bx1 - bx0) / QS) + 1, nz = Math.ceil((bz1 - bz0) / QS) + 1, sx0 = ox + Math.floor((bx0 - ox) / QS) * QS, sz0 = oz + Math.floor((bz0 - oz) / QS) * QS;
    const rep = new Array(nx * nz).fill(null), rp = new Int32Array(nx * nz).fill(-1);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x0 = sx0 + i * QS, z0 = sz0 + j * QS, p = near(x0 + QS / 2, z0 + QS / 2, x0, z0, x0 + QS, z0 + QS); if (p) { rep[j * nx + i] = p; rp[j * nx + i] = point(p[0], p[1]); } }
    const through = (p, q) => { if (!p || !q) return 0; for (let k = 1; k < 8; k++) if (solid(p[0] + (q[0] - p[0]) * k / 8, p[1] + (q[1] - p[1]) * k / 8)) return 0; return 1; };
    const lr = new Uint8Array(nx * nz), ld = new Uint8Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i; if (i < nx - 1) lr[c] = through(rep[c], rep[c + 1]); if (j < nz - 1) ld[c] = through(rep[c], rep[c + nx]); }
    // ---- straight from the lamps, on the floor
    for (const l of lamps) for (let gx = Math.floor((l.x - R - bx0) / 4); gx <= Math.floor((l.x + R - bx0) / 4); gx++) for (let gz = Math.floor((l.z - R - bz0) / 4); gz <= Math.floor((l.z + R - bz0) / 4); gz++) {
      const a = buck.get(gx * 1000 + gz); if (!a) continue;
      for (const k of a) { const d2 = (PX[k] - l.x) ** 2 + (PZ[k] - l.z) ** 2; if (d2 > R * R) continue; const v = vis(l, PX[k], PZ[k]); if (v) { const q = H2 / (d2 + H2); PF[k] += l.g * v * q * q; } }
    }
    // ---- thrown back: spread from square to square, a little lost each time
    const src = new Float32Array(nx * nz), KEEP = 0.965; let B = new Float32Array(nx * nz), C = new Float32Array(nx * nz); for (let c = 0; c < nx * nz; c++) if (rp[c] >= 0) B[c] = src[c] = PF[rp[c]];
    for (let t = 0; t < 26; t++) { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i; if (rp[c] < 0) continue; let s = 0, n = 0; if (i && lr[c - 1]) { s += B[c - 1]; n++; } if (lr[c]) { s += B[c + 1]; n++; } if (j && ld[c - nx]) { s += B[c - nx]; n++; } if (ld[c]) { s += B[c + nx]; n++; } C[c] = src[c] * (1 - KEEP) + KEEP * (n ? (s + B[c] * (4 - n)) / 4 : B[c]); } const q = B; B = C; C = q; }
    const cellOf = (x, z) => { const i = Math.floor((x - sx0) / QS), j = Math.floor((z - sz0) / QS); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
    // (at a corner between squares: the mean of those the first is open to)
    const backAt = (c, x, z) => {
      if (c < 0 || rp[c] < 0) return 0.1;
      const i = c % nx, j = (c / nx) | 0, a = x - (sx0 + (i + 0.5) * QS) < 0 ? -1 : 1, b = z - (sz0 + (j + 0.5) * QS) < 0 ? -1 : 1, wx = Math.min(0.5, Math.abs(x - (sx0 + (i + 0.5) * QS)) / QS), wz = Math.min(0.5, Math.abs(z - (sz0 + (j + 0.5) * QS)) / QS);
      const okx = a < 0 ? i > 0 && lr[c - 1] : lr[c], okz = b < 0 ? j > 0 && ld[c - nx] : ld[c], cx = okx ? c + a : c, cz = okz ? c + b * nx : c, cd = okx && okz && rp[c + a + b * nx] >= 0 && (b < 0 ? ld[c + a - nx] : ld[c + a]) ? c + a + b * nx : okx ? cx : cz;
      return B[c] * (1 - wx) * (1 - wz) + B[cx] * wx * (1 - wz) + B[cz] * (1 - wx) * wz + B[cd] * wx * wz;
    };
    const n = sq.length, quads = new Float32Array(n * 12);
    sq.forEach(([x0, z0, x1, z1, v, e], q) => { const o = q * 12, c = cellOf((x0 + x1) / 2, (z0 + z1) / 2); quads[o] = x0; quads[o + 1] = z0; quads[o + 2] = x1; quads[o + 3] = z1; for (let k = 0; k < 4; k++) { const s = e[k] ? 0.8 : 1; quads[o + 4 + k] = PF[v[k]] * s; quads[o + 8 + k] = backAt(c, PX[v[k]], PZ[v[k]]) * s; } });
    // ---- the walls: a column every 0.8 m or less, a row every 0.6 m or so
    const faces = BR.faces(S), rows = Math.max(6, Math.round(4 + H * 0.5)), ys = []; for (let k = 0; k < rows; k++) ys.push((H - 0.28) * k / (rows - 1)); ys.push(H);
    for (const F of faces) {
      const L = F.b - F.a, m = Math.max(1, Math.ceil(L / QS - 0.05)); F.us = []; F.b0 = []; F.f = ys.map(() => []);
      for (let k = 0; k <= m; k++) {
        const u = F.a + L * k / m, us = Math.min(F.b - 0.05, Math.max(F.a + 0.05, u)), x = F.ax === 'x' ? F.at + F.n * 0.06 : us, z = F.ax === 'x' ? us : F.at + F.n * 0.06;
        F.us.push(u); F.b0.push(backAt(cellOf(x, z), x, z)); const col = ys.map(() => 0);
        for (const l of lamps) {
          const dx = l.x - x, dz = l.z - z, nd = (F.ax === 'x' ? dx : dz) * F.n; if (nd <= 0.05) continue; const d2 = dx * dx + dz * dz; if (d2 > R * R) continue; const v = vis(l, x, z); if (!v) continue;
          for (let y = 0; y < ys.length; y++) { const dy = Math.max(0.1, H - ys[y]), r2 = d2 + dy * dy + 0.35; col[y] += l.g * v * dy * nd / (r2 * r2) * H2; }
        }
        // (a corner where two walls meet, and the foot of a wall, a little darker)
        const s = (k === 0 && F.ea < 0) || (k === m && F.eb < 0) ? 0.84 : 1; for (let y = 0; y < ys.length; y++) F.f[y].push((col[y] + FILL) * s * (y === 0 ? 0.88 : 1));
      }
    }
    // (on: what falls on a wall's face standing at a place, y up it, turned to (nx, nz): in the walls' own measure)
    const on = (x, y, z, nx, nz) => {
      let f = 0; const px = x + nx * 0.06, pz = z + nz * 0.06;
      for (const l of lamps) { const dx = l.x - px, dz = l.z - pz, nd = dx * nx + dz * nz, d2 = dx * dx + dz * dz; if (nd <= 0.05 || d2 > R * R) continue; const v = vis(l, px, pz); if (!v) continue; const dy = Math.max(0.1, H - y), r2 = d2 + dy * dy + 0.35; f += l.g * v * dy * nd / (r2 * r2) * H2; }
      return { f: f + FILL, b: backAt(cellOf(px, pz), px, pz) };
    };
    return { H, on, n, quads, faces, ys, solid, clear, at: (x, z) => { let f = 0; for (const l of lamps) { const d2 = (x - l.x) ** 2 + (z - l.z) ** 2; if (d2 > R * R) continue; const q = H2 / (d2 + H2); f += l.g * vis(l, x, z) * q * q; } return { f, b: backAt(cellOf(x, z), x, z) }; }, back: (x, z) => backAt(cellOf(x, z), x, z) };
  };
  if (!G.LevelGen) return;   // (tests/backroom_check.js: the numbers are all it needs)
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U;
  const P = () => G.Props;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // sizes other files build by too (the duel's cover, js/coop/cover.js), in metres: a turn of the wallpaper, the skirting, the strip
  // under the ceiling, a turn of the carpet, a ceiling board
  const PAPER = BR.PAPER = 1.06, SKIRT = BR.SKIRT = 0.11, STRIP = BR.STRIP = 0.05, CARPET = BR.CARPET = 1.6, BW = BR.BW = 1.2, BD = BR.BD = 0.6;
  // the ceilings: an area's, an elite's, the rooms', the guardian's hall and the way to it
  BR.H = { area: 6.6, elite: 9, room: 7, hall: 14, road: 6.6 };

  // the paper, the carpet, the boards; one colour of light, from the lamps. The fog is the far end of an unlit room
  G.Tex.BIOMES.backroom = { name: 'バックルーム', stone: '#b9ab62', stone2: '#b9ab62', floor: '#a49c62', trim: '#d6cbab', rock: '#6a5a34', wood: '#8a6f4c', fog: '#1d1608', fogD: 0.0135, hemiS: '#ad9d73', hemiG: '#957f50', amb: 0.52, moon: '#ffe9b8', moonI: 0.35, sunDir: [0.004, 1, 0.006], torch: '#ffe6a8', flame: 0xffe6a8, cloth: '#8c8254', accent: 'bones', floorTex: 'earth',
    // (yellow in every kind of area, on the way to the guardian and in the fight too: game.js, applyMood)
    mood: { c: '#6a5826', vig: 'rgba(38,30,6,0.5)', p: [1, 0.9, 0.62], dread: '#3a2e12', moon: '#ffd98a', edge: '30,23,4' } };

  // How strong the wallpaper's pattern is: A half of the first one, B made out from close by and one colour a few steps off, C next to plain.
  // PAT is the one to use
  const PATS = { A: 0.5, B: 0.22, C: 0.06 }, PAT = PATS.B;
  // How much else there is to see: stain what age has done to paper, paint and boards, grain the roughness of paper, carpet and boards,
  // line the ceiling's grid, dirt how many marks lie on it all and faint how much
  // of one shows (marks below). The rooms are meant to be blank, even, nobody's
  const LOOK = { pat: PAT, stain: 0.15, grain: 0.5, line: 0.35, dirt: 0.18, faint: 0.55 }, gl = (v) => v.toFixed(4);

  // ---------------------------------------------------------------- surfaces (baked on the GPU by gfx.js, X.tex: colour, normal, occlusion / roughness / metalness)
  const SURF = {
    // the wallpaper (1.06 m a tile, two widths of a roll): old mustard, twelve columns of it, each a pale upright band that ends under a pair
    // of arrow heads, one over the other, the next column's half a step lower; pressed a little into the paper; a seam at each roll's
    // edge; sunned and damp in slow drifts (a and v are measured as if it were all twice the size)
    brPaper: [1024, 0.35, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 2., 1.), n2 = fbm(uv, 9., 2.), n3 = vnoise(uv * 420., 420., 3.), fib = fbmA(uv, vec2(160., 24.), 4.);
  float s = uv.x * 12., a = abs(fract(s) - .5) * .1767, v = fract(uv.y * 4. + mod(floor(s), 2.) * .5) * .53;
  float thr = .8 + .4 * vnA(uv * vec2(180., 60.), vec2(180., 60.), 14.), t = v + a * .95;
  float one = smoothstep(.424, .428, t) * smoothstep(.478, .474, t) * smoothstep(.078, .074, a), two = smoothstep(.376, .379, t) * smoothstep(.402, .399, t) * smoothstep(.070, .066, a);
  float tail = smoothstep(.402, .406, t) * smoothstep(.418, .414, t) * smoothstep(.050, .046, a);
  float side = smoothstep(.0535, .0575, a), top = smoothstep(.36, .366, t) * smoothstep(.482, .477, t) * (1. - side), edge = smoothstep(.0515, .0535, a) * smoothstep(.0585, .0565, a) * (1. - top);
  float worn = smoothstep(.35, .7, fbm(uv, 5., 6.) + (n3 - .5) * .25);
  float ink = clamp(one * .95 + two * .62 + tail * .25 + edge * .3, 0., 1.) * thr * (.6 + .4 * worn), band = clamp(side * .8 + top, 0., 1.) * (.8 + .2 * worn);
  vec3 base = vec3(.80, .76, .495), dark = vec3(.625, .56, .27);
  vec3 c = mix(base, vec3(.725, .67, .375), band * ${gl(LOOK.pat * 1.2)});
  c = mix(c, dark, ink * ${gl(LOOK.pat)});
  c = mix(c, c * vec3(.93, .88, .74), smoothstep(.45, .8, n1) * ${gl(LOOK.stain)});
  c *= 1. + ((n2 - .5) * .10 + (n3 - .5) * .045 + (fib - .5) * .06) * ${gl(LOOK.grain)};
  float r = min(fract(uv.x * 2.), 1. - fract(uv.x * 2.)) * .53, seam = smoothstep(.0016, .0004, r), lift = smoothstep(.02, .0, fract(uv.x * 2.) * .53);
  c *= 1. - seam * ${gl(0.12 + 0.3 * LOOK.pat)}; c = mix(c, c * vec3(.9, .85, .72), lift * ${gl(0.3 * LOOK.stain)});
  float spot = smoothstep(.80, .9, fbm(uv, 7., 9.)); c = mix(c, c * vec3(.80, .70, .52), spot * ${gl(0.4 * LOOK.stain)});
  h = .5 + ink * ${gl(0.05 * LOOK.pat)} + ((fib - .5) * .07 + (n3 - .5) * .03) * ${gl(LOOK.grain)} - seam * .08 + lift * .03;
  col = S(c); rough = .84 + (n3 - .5) * .06 - ink * .06 + spot * .05; metal = 0.;
}`],
    // the carpet (1.6 m a tile): short loops of greyed yellow and brown yarn, trodden flat in drifts, never quite dry
    brCarpet: [1024, 1.1, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 13., 2.), n3 = vnoise(uv * 300., 300., 3.), n4 = vnoise(uv * 512., 512., 8.);
  vec2 w = uv + (vec2(fbm(uv, 8., 4.), fbm(uv, 8., 5.)) - .5) * .012;
  vec3 t = voro(w, 150., 6.), t2 = voro(w, 74., 7.);
  float loop = smoothstep(.62, .08, t.x), clump = smoothstep(.75, .1, t2.x);
  float lay = smoothstep(.4, .72, fbmA(uv, vec2(5., 9.), 9.));
  vec3 c = vec3(.665, .662, .42) + (mix(vec3(.585, .58, .355), vec3(.72, .725, .465), clamp(loop * .8 + (t.z - .5) * .5, 0., 1.)) - vec3(.665, .662, .42)) * ${gl(LOOK.grain)};
  c = mix(c, vec3(.56, .50, .32), step(.86, t.z) * ${gl(0.55 * LOOK.grain)}); c = mix(c, vec3(.80, .77, .54), step(.93, t2.z) * ${gl(0.3 * LOOK.grain)});
  c *= .95 + ((clump - .56) * .16 + (n3 - .5) * .12 + (n4 - .5) * .08) * ${gl(LOOK.grain)};
  c = mix(c, c * vec3(1.03, 1.025, .99), lay * .5); c *= 1. - smoothstep(.45, .85, n1) * .02;
  float damp = smoothstep(.6, .8, fbm(uv, 4., 11.) * .8 + n2 * .2); c = mix(c, c * vec3(.88, .86, .80), damp * ${gl(0.14 * LOOK.stain)});
  h = .3 + loop * .34 * (1. - lay * .4) + clump * .16 + (n3 - .5) * .12;
  col = S(c); rough = .97 - damp * .22; metal = 0.;
}`],
    // four ceiling boards of mineral wool in their metal frame (each 1.33 by 0.67 m): two clean ones, one ringed by old water, one with
    // a corner gone soft. Short worm holes and pin holes; the frame's face, a dark line where the board lies on it
    brBoard: [1024, 0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv * 2., id = floor(mod(q, 2.)), f = fract(q), p = f * vec2(1.3333, .6667);
  float k = id.x + id.y * 2.;
  float e = min(min(p.x, 1.3333 - p.x), min(p.y, .6667 - p.y));
  float bar = smoothstep(.0135, .0125, e), gap = smoothstep(.0125, .0145, e) * smoothstep(.022, .017, e);
  float n1 = fbm(uv, 4., 1. + k), n2 = fbm(uv, 24., 2.), n3 = vnoise(uv * 400., 400., 3.);
  vec2 wv = uv * vec2(1., 1.) + (vec2(fbm(uv, 40., 4.), fbm(uv, 40., 5.)) - .5) * .02;
  vec3 a = voro(vec2(wv.x, wv.y), 96., 6.); float fis = smoothstep(.93, .975, ridge(wv, 26., 7.)) * smoothstep(.48, .56, fbm(uv, 60., 8.));
  vec3 b = voro(uv, 190., 9.); float pin = smoothstep(.2, .1, b.x) * step(.62, b.z), pit = smoothstep(.16, .08, a.x) * step(.8, a.z);
  float hole = clamp(fis + pin * .7 + pit, 0., 1.);
  vec3 c = vec3(.82, .785, .65) * (1. + (n1 - .5) * ${gl(0.10 * LOOK.stain)} + ((n2 - .5) * .04 + (n3 - .5) * .05) * ${gl(LOOK.grain)});
  c = mix(c, vec3(.52, .47, .34), hole * ${gl(0.6 * LOOK.grain)});
  if (k > 1.5) {
    vec2 o = k > 2.5 ? vec2(1.22, .60) : vec2(.52, .33); float R = k > 2.5 ? .30 : .24;
    float d = length((p - o) * vec2(1., 1.15)) + (fbm(uv, 10., 12.) - .5) * .11 + (fbm(uv, 40., 13.) - .5) * .018;
    float ring = smoothstep(R + .012, R, d) * smoothstep(R - .035, R - .006, d), in1 = smoothstep(R, R - .05, d), ring2 = smoothstep(R * .62 + .01, R * .62, d) * smoothstep(R * .62 - .03, R * .62 - .005, d);
    c = mix(c, vec3(.70, .63, .43), in1 * .4); c = mix(c, vec3(.56, .48, .28), ring * .4 + ring2 * .16);
    h = 0.; hole = max(hole, 0.);
  }
  c = mix(c, vec3(.34, .28, .16), gap * ${gl(LOOK.line)}); c = mix(c, vec3(.52, .45, .28), bar * ${gl(Math.min(1, LOOK.line * 1.4))});
  h = .45 - hole * ${gl(0.3 * LOOK.grain)} + (n3 - .5) * ${gl(0.05 * LOOK.grain)} + ((bar * .10) - gap * .12) * ${gl(LOOK.line)};
  col = S(c); rough = mix(.95, .5, bar); metal = 0.;
}`],
    // painted wood and plaster (2 m a tile): the skirting, the strips, the frames; pale, scuffed, a little grey where the mop runs
    brPaint: [512, 0.4, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 16., 2.), n3 = vnoise(uv * 256., 256., 3.);
  float scuff = smoothstep(.72, .82, fbmA(uv, vec2(9., 46.), 4.)) * smoothstep(.45, .7, n1), chip = smoothstep(.80, .83, fbm(uv, 30., 5.));
  vec3 c = vec3(.86, .82, .69) * (1. + ((n2 - .5) * .07 + (n3 - .5) * .03) * ${gl(LOOK.grain)}); c = mix(c, c * vec3(.90, .87, .79), smoothstep(.5, .85, n1) * ${gl(0.5 * LOOK.stain)});
  c = mix(c, vec3(.52, .46, .35), scuff * ${gl(0.4 * LOOK.stain)}); c = mix(c, vec3(.68, .62, .47), chip * ${gl(0.5 * LOOK.stain)});
  h = .5 + (n3 - .5) * .03 - chip * ${gl(0.07 * LOOK.stain)}; col = S(c); rough = .62 + n1 * .12 + scuff * .1; metal = 0.;
}`],
    // sheet steel under office paint (2 m a tile): shutters, lift doors, a desk's legs (the material's colour tints it)
    brSteel: [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 14., 2.), n3 = vnoise(uv * 256., 256., 3.), run = smoothstep(.62, .85, fbmA(uv, vec2(40., 3.), 6.));
  float chip = smoothstep(.76, .785, fbm(uv, 26., 5.) * .6 + n2 * .4) * ${gl(Math.min(1, LOOK.stain * 2))};
  vec3 c = vec3(.78) * (1. + (n2 - .5) * .04 + (n3 - .5) * .02) * (1. - (run * .10 + smoothstep(.45, .85, n1) * .14) * ${gl(LOOK.stain)});
  c = mix(c, vec3(.36, .29, .21), chip * .8);
  h = .5 + (n3 - .5) * .02 - chip * .06; col = S(c); rough = .5 + n1 * .16 + chip * .2; metal = .05;
}`],
    // corrugated board (0.8 m a tile): brown paper, the flutes just showing through, scuffed pale along nothing in particular
    brCard: [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 20., 2.), n3 = vnoise(uv * 256., 256., 3.), fl = .5 + .5 * sin(uv.x * 6.2831853 * 110.), fib = fbmA(uv, vec2(24., 180.), 4.);
  vec3 c = vec3(.70, .565, .40) * (1. + (n1 - .5) * .10 + (n2 - .5) * .08 + (fib - .5) * .10 + (n3 - .5) * .05 + (fl - .5) * .035);
  float wear = smoothstep(.72, .84, n2 * .6 + n1 * .4); c = mix(c, vec3(.80, .69, .53), wear * .5); c = mix(c, c * vec3(.72, .66, .56), smoothstep(.66, .84, fbm(uv, 3., 7.)) * .6);
  h = .5 + (fl - .5) * .06 + (n3 - .5) * .04; col = S(c); rough = .93; metal = 0.;
}`],
    // a desk's plastic veneer that means to be oak (1.6 m a tile, its grain along u)
    brVeneer: [512, 0.25, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float g = fbmA(uv, vec2(4., 60.), 1.), g2 = fbmA(uv, vec2(14., 220.), 2.), n1 = fbm(uv, 3., 3.), n3 = vnoise(uv * 256., 256., 4.);
  vec3 c = mix(vec3(.62, .485, .325), vec3(.69, .55, .375), smoothstep(.3, .7, g)) * (1. + (g2 - .5) * .22 + (n3 - .5) * .03);
  c = mix(c, c * vec3(.82, .78, .70), smoothstep(.5, .8, n1) * .35);
  h = .5 + (g2 - .5) * .05; col = S(c); rough = .48 + n1 * .18; metal = 0.;
}`],
  };
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();

  // ---------------------------------------------------------------- pictures drawn on a canvas (no dice: a fixed sequence)
  const GC = {}, gk = (k, f) => GC[k] || (GC[k] = f());
  const canvasTex = (wd, ht, draw, o) => {
    const c = document.createElement('canvas'); c.width = wd; c.height = ht; const g = c.getContext('2d'); draw(g, wd, ht);
    const t = new THREE.CanvasTexture(c); t.colorSpace = o && o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  };
  const prand = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // the lamp's cover: milky prisms, the two tubes behind it brighter than the rest, dead flies in a corner
  const lampTex = () => canvasTex(256, 256, (g) => {
    const r = prand(77); g.fillStyle = '#e9e7df'; g.fillRect(0, 0, 256, 256);
    for (const y of [80, 176]) { const q = g.createLinearGradient(0, y - 46, 0, y + 46); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, 'rgba(255,255,255,0.95)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(8, y - 46, 240, 92); }
    for (const [x0, x1] of [[0, 26], [256, 230]]) { const q = g.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, 'rgba(120,112,90,0.5)'); q.addColorStop(1, 'rgba(120,112,90,0)'); g.fillStyle = q; g.fillRect(Math.min(x0, x1), 0, 26, 256); }
    for (let i = 0; i < 64; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.05)'; g.fillRect(i * 4, 0, 2, 256); g.fillRect(0, i * 4, 256, 2); }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(40,30,16,${0.25 + r() * 0.5})`; const e = r() < 0.7; g.beginPath(); g.ellipse(e ? 20 + r() * 60 : r() * 256, e ? 210 + r() * 34 : 244, 0.8 + r() * 1.4, 0.7 + r(), r() * 6, 0, 7); g.fill(); }
  });
  // what is printed on a carton: this way up, keep dry, it breaks
  const printTex = () => canvasTex(256, 128, (g) => {
    g.clearRect(0, 0, 256, 128); g.fillStyle = g.strokeStyle = '#3a2a1a'; g.lineWidth = 7; g.lineCap = 'butt';
    for (const x of [26, 62]) { g.beginPath(); g.moveTo(x, 18); g.lineTo(x + 17, 48); g.lineTo(x - 17, 48); g.closePath(); g.fill(); g.fillRect(x - 5, 46, 10, 46); } g.fillRect(6, 100, 76, 8);
    g.beginPath(); g.arc(130, 60, 32, Math.PI, 0); g.closePath(); g.fill(); g.beginPath(); g.moveTo(130, 58); g.lineTo(130, 96); g.arc(122, 96, 8, 0, Math.PI * 0.9); g.stroke();
    g.beginPath(); g.moveTo(190, 20); g.lineTo(238, 20); g.quadraticCurveTo(238, 66, 218, 70); g.lineTo(218, 96); g.lineTo(234, 104); g.lineTo(194, 104); g.lineTo(210, 96); g.lineTo(210, 70); g.quadraticCurveTo(190, 66, 190, 20); g.fill();
    g.globalCompositeOperation = 'destination-out'; g.lineWidth = 3; g.beginPath(); g.moveTo(216, 18); g.lineTo(208, 36); g.lineTo(220, 44); g.lineTo(212, 62); g.stroke(); g.globalCompositeOperation = 'source-over';
  });
  // the marks (4 by 2 squares): 0 water run down the paper, 1 paper torn off its plaster, 2 a wet patch in the carpet, 3 the pile trodden
  // flat, 4 a brown ring on the boards, 5 hands and shoulders along a wall, 6 mould in dots, 7 paler where something hung
  const markTex = () => canvasTex(1024, 512, (g) => {
    const cell = (k, f) => { g.save(); g.translate((k % 4) * 256, (k >> 2) * 256); g.beginPath(); g.rect(2, 2, 252, 252); g.clip(); f(prand(100 + k * 31)); g.restore(); };
    const blob = (cx, cy, rx, ry, rgb, a, soft) => { const q = g.createRadialGradient(0, 0, soft ?? 0.2, 0, 0, 1); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(1, `rgba(${rgb},0)`); g.save(); g.translate(cx, cy); g.scale(rx, ry); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
    // (a round of n uneven spokes, drawn smooth; a finer unevenness on it)
    const edge = (r, cx, cy, R, j, n) => { const a = [], m = n * 4; for (let i = 0; i < n; i++) a.push(R * (1 - j / 2 + r() * j)); g.beginPath(); for (let i = 0; i <= m; i++) { const u = (i % m) / 4, f = Math.floor(u), t = u - f, e = t * t * (3 - 2 * t), q = (a[f % n] * (1 - e) + a[(f + 1) % n] * e) * (1 + 0.012 * Math.sin(i % m * 2.4 + R)), w = i / m * Math.PI * 2, x = cx + Math.cos(w) * q, y = cy + Math.sin(w) * q; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
    cell(0, (r) => {
      for (let i = 0; i < 34; i++) { const x = 34 + r() * 188, L = 60 + r() * 178 * (1 - Math.abs(x - 128) / 150), wd = 3 + r() * 16, q = g.createLinearGradient(0, 0, 0, L); q.addColorStop(0, `rgba(96,62,18,${0.12 + r() * 0.12})`); q.addColorStop(0.85, `rgba(96,62,18,${0.05 + r() * 0.1})`); q.addColorStop(1, 'rgba(70,42,10,0)'); g.fillStyle = q; g.fillRect(x, 2, wd, L); if (r() < 0.4) { g.fillStyle = 'rgba(66,38,8,0.30)'; g.fillRect(x, 2, 1.2, L * 0.94); } }
      for (let i = 0; i < 9; i++) blob(66 + r() * 124, 4 + r() * 30, 20 + r() * 34, 12 + r() * 26, '88,56,16', 0.22);
    });
    cell(1, (r) => {
      // (a strip of the paper come away from the top: the plaster under it with its old paste. One side parted along a seam, the other torn;
      // its foot is where the strip folds over and hangs: curl below)
      const n = 80, pt = [], pr = []; let d = 0, v = 0; for (let i = 0; i <= n; i++) { d = d * 0.8 + (r() - 0.5) * 3; v = v * 0.97 + d; pt.push([64 + Math.sin(i * 0.11) * 1.2 + (r() - 0.5) * 0.8, 1 + i * 3.2]); pr.push([188 + v * Math.min(1, (n - i) / 14) + (r() - 0.5) * 2, 1 + i * 3.2]); }
      const path = () => { g.beginPath(); pt.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); for (let i = pr.length - 1; i >= 0; i--) g.lineTo(pr[i][0], pr[i][1]); g.closePath(); };
      g.shadowColor = 'rgba(30,18,4,0.55)'; g.shadowBlur = 7; g.shadowOffsetX = -2; path(); g.fillStyle = 'rgba(206,198,172,1)'; g.fill(); g.shadowColor = 'transparent';
      g.save(); path(); g.clip(); for (let i = 0; i < 70; i++) blob(60 + r() * 136, r() * 256, 8 + r() * 30, 5 + r() * 18, r() < 0.5 ? '158,142,100' : '224,218,196', 0.3); for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(118,100,62,${0.10 + r() * 0.14})`; g.fillRect(64 + r() * 100, r() * 250, 8 + r() * 30, 1); } g.fillStyle = 'rgba(60,42,16,0.35)'; g.fillRect(64, 246, 130, 8); g.restore();
      g.beginPath(); pr.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineWidth = 3; g.strokeStyle = 'rgba(236,228,200,0.9)'; g.stroke();
    });
    cell(2, (r) => { for (let i = 0; i < 5; i++) { edge(r, 128 + (r() - 0.5) * 50, 128 + (r() - 0.5) * 50, 46 + r() * 38, 0.5, 18); g.fillStyle = 'rgba(70,54,20,0.085)'; g.filter = 'blur(5px)'; g.fill(); } g.filter = 'none'; blob(128, 128, 108, 100, '70,54,20', 0.11); });
    cell(3, (r) => { for (let i = 0; i < 240; i++) { const x = r() * 256, y = r() * 256, d = Math.hypot(x - 128, y - 128); if (d > 116) continue; g.strokeStyle = r() < 0.5 ? `rgba(240,228,170,${0.07 * (1 - d / 120)})` : `rgba(40,30,10,${0.10 * (1 - d / 120)})`; g.lineWidth = 2 + r() * 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 12 + r() * 26, y + (r() - 0.5) * 9); g.stroke(); } });
    cell(4, (r) => { for (const [R, a] of [[104, 0.34], [82, 0.24], [50, 0.2]]) { edge(r, 128 + (r() - 0.5) * 16, 128 + (r() - 0.5) * 16, R, 0.26, 22); g.fillStyle = 'rgba(120,78,24,0.13)'; g.fill(); g.lineWidth = 4; g.strokeStyle = `rgba(74,42,10,${a})`; g.filter = 'blur(1.4px)'; g.stroke(); g.filter = 'none'; } });
    cell(5, (r) => { for (let i = 0; i < 40; i++) blob(60 + r() * 136, 128 + (r() - 0.5) * 90, 14 + r() * 40, 8 + r() * 22, '58,40,14', 0.07); for (let i = 0; i < 16; i++) { g.strokeStyle = `rgba(48,32,12,${0.10 + r() * 0.16})`; g.lineWidth = 1 + r() * 2; const x = 14 + r() * 150, y = 90 + r() * 90; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20 + r() * 60, y + (r() - 0.5) * 14); g.stroke(); } });
    cell(6, (r) => { for (let i = 0; i < 420; i++) { const a = r() * 6.28, d = Math.pow(r(), 0.7) * 112, x = 128 + Math.cos(a) * d, y = 170 + Math.sin(a) * d * 0.72; g.fillStyle = `rgba(${r() < 0.6 ? '34,32,18' : '62,56,30'},${(0.22 + r() * 0.4) * (1 - d / 124)})`; g.beginPath(); g.arc(x, y, 0.8 + r() * 3.4, 0, 7); g.fill(); } blob(128, 170, 100, 74, '46,40,18', 0.2); });
    cell(7, () => { g.fillStyle = 'rgba(248,238,184,0.20)'; g.fillRect(52, 40, 152, 176); g.strokeStyle = 'rgba(70,48,16,0.26)'; g.lineWidth = 3; g.strokeRect(51, 39, 154, 178); g.fillStyle = 'rgba(30,20,8,0.75)'; g.beginPath(); g.arc(128, 30, 2.4, 0, 7); g.fill(); });
  });

  // ---------------------------------------------------------------- materials (made once, kept in the field's table of materials)
  // The hole torn in a carpet: thirteen corners round its middle, [x, z]. One shape, turned each time
  const HOLE = []; for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283 + (hsh(18, i, 91) - 0.5) * 0.24, r = 0.62 + hsh(18, i, 92) * 0.36; HOLE.push([Math.cos(a) * r, Math.sin(a) * r * 0.86]); }
  // The inside of it, in a floor that has none: drawn where it is, but as deep (to the depth test) as the floor over it, a hair above it. A
  // plane's depth goes evenly over the screen, so a face keeps the floor's depth at every pixel. The floor: the object's own y = 0; and
  // only what is seen through the hole's mouth is drawn (where the look at it goes through the floor: inside those corners)
  // (the mouth by the way round it: how far out its edge is, 1024 to the turn)
  const mouth = () => gk('mouthT', () => {
    const n = 1024, d = new Uint16Array(n);
    for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * 6.283185, c = Math.cos(a), e = Math.sin(a); let r = 0; for (let i = 0; i < 13; i++) { const [px, pz] = HOLE[i], [qx, qz] = HOLE[(i + 1) % 13], dx = qx - px, dz = qz - pz, det = c * dz - e * dx; if (Math.abs(det) < 1e-9) continue; const t = (px * dz - pz * dx) / det, u = (px * e - pz * c) / det; if (t > 0 && u >= -1e-4 && u <= 1.0001) r = Math.max(r, t); } d[k] = THREE.DataUtils.toHalfFloat(r); }
    const t = new THREE.DataTexture(d, n, 1, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  });
  const through = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.pitR = { value: mouth() };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPitL; varying vec3 vPitC;').replace('#include <project_vertex>', `#include <project_vertex>
  { vec3 wp = (modelMatrix * vec4(transformed, 1.)).xyz; float fy = modelMatrix[3].y + .004, d = wp.y - cameraPosition.y;
    vPitL = transformed; vPitC = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
    if (cameraPosition.y > fy + .02 && wp.y < fy) { vec4 q = projectionMatrix * viewMatrix * vec4(cameraPosition + (wp - cameraPosition) * ((fy - cameraPosition.y) / d), 1.); gl_Position.z = q.z / q.w * gl_Position.w; } }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vPitL; varying vec3 vPitC;
uniform highp sampler2D pitR;`).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (vPitL.y < -.0005) { vec2 q = vPitC.xz + (vPitL.xz - vPitC.xz) * (-vPitC.y / (vPitL.y - vPitC.y)); if (length(q) > textureLod(pitR, vec2(atan(q.y, q.x) / 6.283185, .5), 0.).r) discard; }`);
    };
    m.customProgramCacheKey = () => 'brPit';
  };
  // What stands on the carpet is held to it by its shadow. The light from straight above has one (game.js: moon), but it is a third of
  // what falls on a floor here and its shadow is hardly seen. The carpet alone takes that same shadow darker, and softly: a core close
  // under a thing, a skirt wide round it, as under a broad lamp. Where there is no shadow nothing changes. (No bias: a carpet's one face
  // looks up and throws none itself, so a sole a finger over it still counts)
  const SHADE = BR.SHADE = 0.3;
  const grounded = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBrK;').replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
  vBrK = vec2(0.);
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    { mat4 sm = directionalShadowMatrix[0]; vBrK = vec2(length(sm[0].xy), (sm * worldPosition).z - .004 * length(vec3(sm[0].z, sm[1].z, sm[2].z))); }
  #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBrK;').replace('#include <aomap_fragment>', `#include <aomap_fragment>
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if (receiveShadow) {
    vec2 sc = vDirectionalShadowCoord[0].xy; float z = vBrK.y;
    if (z <= 1. && sc.x > 0. && sc.x < 1. && sc.y > 0. && sc.y < 1.) {
      float a0 = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))), near = 0., wide = 0.;
      for (int i = 0; i < 6; i++) { float a = a0 + float(i) * 2.39996; near += step(unpackRGBAToDepth(textureLod(directionalShadowMap[0], sc + vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / 6.) * vBrK.x * .1, 0.)), z); }
      for (int i = 0; i < 14; i++) { float a = a0 * 1.7 + float(i) * 2.39996; wide += step(unpackRGBAToDepth(textureLod(directionalShadowMap[0], sc + vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / 14.) * vBrK.x * .46, 0.)), z); }
      float k = 1. - (1. - ${SHADE.toFixed(3)}) * min(1., near / 6. * .5 + wide / 14. * 2.2); reflectedLight.directDiffuse *= k; reflectedLight.indirectDiffuse *= k;
    }
  }
  #endif`);
    };
    m.customProgramCacheKey = () => 'brFloor';
  };
  // (seen through your own eyes you have no body to throw one: something the size of you does, drawn by nothing else)
  function selfShade(w) {
    w.deferred.push((grp) => {
      const m = new THREE.Mesh(gk('selfG', () => { const g = new THREE.CylinderGeometry(0.17, 0.2, 1, 12); g.scale(1.35, 1, 0.9); g.translate(0, 0.5, 0); return g; }), gk('selfM', () => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.FrontSide })));
      m.name = 'brSelf'; m.castShadow = true; m.frustumCulled = false; m.position.set(0, -50, 0);
      m.onBeforeRender = () => { const P = G.player; if (!P || !P.pos) return; m.position.set(P.pos.x, P.dead ? -50 : P.pos.y + 0.1, P.pos.z); m.rotation.y = P.yaw || 0; m.scale.set(1, Math.max(0.6, (P.height || 1.8) - 0.2), 1); };
      grp.add(m);
    });
  }
  const MK = ['brWall', 'brPlain', 'brFloor', 'brCeil', 'brTrim', 'brSteel', 'brCard', 'brDesk', 'brPlas', 'brLamp', 'brDark', 'brPrint', 'brPit'];
  function mats(w) {
    const M = G.Tex.materials('backroom');
    if (!M.brWall) {
      regSurf();
      const X = G.GFX, t = G.Tex.tex || {};
      const tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (tex, color, rough, ns, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map || null, normalMap: tex.normalMap || null, color: new THREE.Color(color), roughness: rough, metalness: tex.orm ? 1 : 0 }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm, metalnessMap: tex.orm } : null, extra || {})); m.normalScale.set(ns, ns); m.envMapIntensity = 0.35; return m; };
      const pt = tx('brPaint', t.smooth);
      const L = {
        brWall: mat(tx('brPaper', t.smooth), '#ffffff', 1, 0.7), brPlain: mat(pt, '#e6dba8', 1, 0.4), brFloor: mat(tx('brCarpet', t.cloth), '#ffffff', 1, 1),
        // (the boards look down: the light straight from above that gives a body its shadow is not stopped by them)
        brCeil: mat(tx('brBoard', t.smooth), '#ffffff', 1, 0.9, { shadowSide: THREE.FrontSide }),
        brTrim: mat(pt, '#ffffff', 1, 0.5, { shadowSide: THREE.FrontSide }), brSteel: mat(tx('brSteel', t.metal), '#e2dfd6', 1, 0.5), brCard: mat(tx('brCard', t.smooth), '#ffffff', 1, 0.5), brDesk: mat(tx('brVeneer', t.planks), '#ffffff', 1, 0.4),
        brPlas: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.46, metalness: 0 }), brDark: new THREE.MeshStandardMaterial({ color: 0x120c05, emissive: 0x2c2110, roughness: 1, metalness: 0 }),
        brPrint: new THREE.MeshStandardMaterial({ map: printTex(), roughness: 0.93, metalness: 0, alphaTest: 0.4 }),
        brPit: new THREE.MeshStandardMaterial({ color: 0xc8b98c, roughness: 1, metalness: 0 }),
        brLamp: new THREE.MeshBasicMaterial({ map: lampTex(), fog: false, shadowSide: THREE.FrontSide }),
      };
      for (const k of MK) { const m = L[k]; m.name = k; if (m.isMeshStandardMaterial) m.envMapIntensity = 0.35; M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; }
      through(M.brPit); through(M.vc.brPit); grounded(M.brFloor); grounded(M.vc.brFloor);
      // the stone, the flags and the timber of what every field shares (the merchant's stalls, an altar, the forge) in this field's own:
      // plaster and paint, carpet, veneer
      const as = (k, from, color) => { const m = L[from].clone(); if (color) m.color.set(color); M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; if (from === 'brFloor') { grounded(m); grounded(c); } };
      as('wall', 'brPlain', '#d9cb86'); as('block', 'brPlain', '#d9cb86'); as('trim', 'brTrim'); as('rock', 'brPlain', '#b8a868'); as('floor', 'brFloor'); as('cobble', 'brFloor'); as('wood', 'brDesk'); as('woodDark', 'brDesk', '#a8927a');
      // (the stalls' awnings and mats: the shared cloth is near black, and nothing of it is seen in this light)
      for (const m of [M.cloth2, M.vc.cloth2]) if (m) m.color.set('#a59c84');
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    return M;
  }

  // ================================================================ drawing a place of these rooms
  // The colours the light turns to on each make of thing, from f (straight from the lamps) and b (thrown back): what is thrown back has
  // been from paper to carpet and is browner each time. Added to the world's own even light in the vertex colours, so a floor under a
  // lamp is some five times as bright as one round two corners, and the even light alone falls on what moves
  const TUNE = BR.TUNE = { floor: [1.25, 0.14, 0.34], wall: [0.85, 0.105, 0.13], ceil: [0.27, 0.2], back: [1, 0.88, 0.48], fwd: [1, 0.97, 0.84], up: [1, 1.08, 0.95], on: [3.2, 2.85, 2.0], off: [0.25, 0.225, 0.15], lamp: 0.95, range: 7.5, halo: 0.75 };
  // (what is thrown back is yellower the less of it there is: a dark corner is dull yellow, never grey)
  const thrown = (d, a, b) => { const k = Math.min(1, b), B0 = TUNE.back, B1 = TUNE.fwd; return [d + a, d + a * (B0[1] + (B1[1] - B0[1]) * k), d + a * (B0[2] + (B1[2] - B0[2]) * k)]; };
  // (the mouldings are the palest thing there is)
  const pale = (c) => [c[0] * 1.2, c[1] * 1.36, c[2] * 1.75];
  // (under many lamps at once the light levels off: a hall stays as dim as a room)
  const knee = (v, k) => v / (1 + v * k);
  const floorC = (f, b) => { f = knee(f, 0.45); b = knee(b, 0.6); return thrown(TUNE.floor[0] * f, TUNE.floor[1] + TUNE.floor[2] * b, b); };
  const wallC = (f, b, yh) => { f = knee(f, 0.5); b = knee(b, 0.8); const d = TUNE.wall[0] * f * (1.14 - 0.5 * yh * yh), a = (TUNE.wall[1] + TUNE.wall[2] * b) * (1.2 - 0.4 * yh); return thrown(d, a, b); };
  const ceilC = (b) => { const k = TUNE.ceil[0] + TUNE.ceil[1] * b; return [k, k * TUNE.up[1], k * TUNE.up[2]]; };
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  // a slow unevenness, about 1, a few metres across
  const drift = (x, z, k) => { const i = Math.floor(x / 2.3), j = Math.floor(z / 2.3), u = x / 2.3 - i, v = z / 2.3 - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; };
  // four corners (each [x, y, z]) seen from the side n points to, their uv and colours; split along the diagonal whose ends are alike
  function quad(G0, p, n, uv, c) {
    const b = G0.p.length / 3;
    for (let k = 0; k < 4; k++) { G0.p.push(p[k][0], p[k][1], p[k][2]); G0.n.push(n[0], n[1], n[2]); G0.u.push(uv[k][0], uv[k][1]); const q = c.length === 4 && c[0].length ? c[k] : c; G0.c.push(q[0], q[1], q[2]); }
    const ax = p[1][0] - p[0][0], ay = p[1][1] - p[0][1], az = p[1][2] - p[0][2], bx = p[2][0] - p[0][0], by = p[2][1] - p[0][1], bz = p[2][2] - p[0][2];
    const out = (ay * bz - az * by) * n[0] + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * n[2] > 0;
    const D = c.length === 4 && c[0].length ? Math.abs(c[0][0] - c[2][0]) <= Math.abs(c[1][0] - c[3][0]) : true, o = D ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
    if (out) G0.i.push(b + o[0], b + o[1], b + o[2], b + o[3], b + o[4], b + o[5]); else G0.i.push(b + o[0], b + o[2], b + o[1], b + o[3], b + o[5], b + o[4]);
  }
  const FACE_UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
  // the light on a face at u along it, y up it
  const onFace = (L, F, u, y) => { const m = F.us.length - 1, k = Math.max(0, Math.min(m - 1, Math.floor((u - F.a) / Math.max(0.01, F.b - F.a) * m))), t = Math.max(0, Math.min(1, (u - F.us[k]) / Math.max(0.01, F.us[k + 1] - F.us[k]))); let r = 0; while (r < L.ys.length - 2 && L.ys[r + 1] < y) r++; const s = Math.max(0, Math.min(1, (y - L.ys[r]) / (L.ys[r + 1] - L.ys[r]))); const f = (F.f[r][k] * (1 - t) + F.f[r][k + 1] * t) * (1 - s) + (F.f[r + 1][k] * (1 - t) + F.f[r + 1][k + 1] * t) * s; return { f, b: F.b0[k] * (1 - t) + F.b0[k + 1] * t }; };
  // S as BR.light has it, and: y0 (the floor's height), noFloor, noCeil, marks (how much dirt, 0 .. 1), seed (whose looks), lit: false (its lamps are
  // not told to the sound and give no moving light)
  function paint(w, S) {
    mats(w);
    S.lamps = S.lamps.filter((l) => l.ghost || !S.rects.some((r) => l.x > r.x0 - 0.68 && l.x < r.x1 + 0.68 && l.z > r.z0 - 0.68 && l.z < r.z1 + 0.68));
    const L = BR.light(S), H1 = S.H, y0 = S.y0 || 0, ox = S.ox ?? OFF, oz = S.oz ?? OFF, B = w.batch, dirt = (S.marks ?? 1) * LOOK.dirt, sd = S.seed || 0;
    // ---- the floor
    if (!S.noFloor) { const G0 = B._grp('brFloor'), q = L.quads; for (let k = 0; k < L.n; k++) { const o = k * 12, a = q[o], b = q[o + 1], c = q[o + 2], d = q[o + 3], C = [[a, b], [c, b], [c, d], [a, d]]; quad(G0, C.map(([x, z]) => [x, y0, z]), [0, 1, 0], C.map(([x, z]) => [x / CARPET, -z / CARPET]), C.map(([x, z], i) => mul(floorC(q[o + 4 + i], q[o + 8 + i]), 1 + 0.1 * LOOK.stain * (drift(x, z, 3 + sd) - 0.5)))); } }
    // ---- the walls: paper, skirting, the strip under the ceiling
    const GW = B._grp('brWall'), GT = B._grp('brTrim'), ys = L.ys;
    for (const Fc of L.faces) {
      const X = Fc.ax === 'x', n = X ? [Fc.n, 0, 0] : [0, 0, Fc.n], us = Fc.us, m = us.length - 1, sg = X ? -Fc.n : Fc.n;
      const pt = (u, y, o) => (X ? [Fc.at + Fc.n * o, y0 + y, u] : [u, y0 + y, Fc.at + Fc.n * o]);
      const col = (k, r) => mul(wallC(Fc.f[r][k], Fc.b0[k], ys[r] / H1), 1 + 0.16 * LOOK.stain * (drift(us[k] + Fc.at * 3.1, ys[r] * 1.4 + Fc.at, 7) - 0.5));
      const GQ = Fc.t === 'c' ? B._grp('brPlain') : GW, PQ = Fc.t === 'c' ? 2 : PAPER;
      for (let r = 0; r < ys.length - 1; r++) { const ya = Math.max(ys[r], Fc.y || 0), yb = ys[r + 1]; if (yb - ya < 0.01) continue; for (let k = 0; k < m; k++) quad(GQ, [pt(us[k], ya, 0), pt(us[k + 1], ya, 0), pt(us[k + 1], yb, 0), pt(us[k], yb, 0)], n, [[sg * us[k] / PQ, ya / PQ], [sg * us[k + 1] / PQ, ya / PQ], [sg * us[k + 1] / PQ, yb / PQ], [sg * us[k] / PQ, yb / PQ]], [col(k, r), col(k + 1, r), col(k + 1, r + 1), col(k, r + 1)]); }
      const pil = Fc.t === 'p' || Fc.t === 'c', run = (ya, yb, o, r, up) => {
        // (a moulding o proud of the wall, its ends run on round a corner that turns away; one length to every two columns)
        for (let k = 0; k < m; k += 2) {
          const k1 = Math.min(m, k + 2), a = us[k] - (k === 0 && Fc.ea === 1 ? o : 0), b = us[k1] + (k1 === m && Fc.eb === 1 ? o : 0), c0 = pale(wallC(Fc.f[r][k], Fc.b0[k], ya / H1)), c1 = pale(wallC(Fc.f[r][k1], Fc.b0[k1], ya / H1)), uv = (u, y) => [u / 2, y / 2 + Fc.at * 0.37];
          quad(GT, [pt(a, ya, o), pt(b, ya, o), pt(b, yb, o), pt(a, yb, o)], n, [uv(a, ya), uv(b, ya), uv(b, yb), uv(a, yb)], [c0, c1, c1, c0]);
          const ye = up ? yb : ya, e0 = mul(c0, up ? 1.05 : 0.6), e1 = mul(c1, up ? 1.05 : 0.6); quad(GT, [pt(a, ye, 0), pt(b, ye, 0), pt(b, ye, o), pt(a, ye, o)], [0, up ? 1 : -1, 0], [uv(a, 0), uv(b, 0), uv(b, 0.02), uv(a, 0.02)], [e0, e1, e1, e0]);
        }
      };
      if (Fc.t !== 'o') run(0, pil ? 0.22 : SKIRT, pil ? 0.03 : 0.018, 0, true);
      run(H1 - (pil ? 0.16 : STRIP), H1, pil ? 0.02 : 0.012, ys.length - 2, false);
    }
    // ---- the ceiling: board by board in its frame
    const gone = new Set(), key = (i, j) => i * 4096 + j, lampJ = (l) => Math.round((l.z - oz) / BD) - 1, lampI = (l) => Math.floor((l.x - ox) / BW);
    for (const l of S.lamps) { if (l.ghost) continue; gone.add(key(lampI(l), lampJ(l))); gone.add(key(lampI(l), lampJ(l) + 1)); }
    // (the boards round a lamp that burns catch a little of it, by the corners of the boards)
    const halo = new Map(), glow = (x, z) => halo.get(key(Math.round((x - ox) / BW), Math.round((z - oz) / BD))) || 0;
    if (!S.noCeil) for (const l of S.lamps) { if (!l.s || l.ghost) continue; const I = Math.round((l.x - ox) / BW), J = Math.round((l.z - oz) / BD); for (let i = I - 2; i <= I + 3; i++) for (let j = J - 3; j <= J + 3; j++) { const dx = Math.max(0, Math.abs(ox + i * BW - l.x) - BW / 2), dz = Math.max(0, Math.abs(oz + j * BD - l.z) - BD), v = (l.s === 2 ? 0.55 : 1) * Math.exp(-(dx * dx + dz * dz) / 0.42), q = key(i, j); if (v > 0.01 && v > (halo.get(q) || 0)) halo.set(q, v); } }
    const boardC = (x, z, b, k) => { const c = ceilC(b), g = glow(x, z) * TUNE.halo; return [(c[0] + g) * k, (c[1] + g * 0.9) * k, (c[2] + g * 0.6) * k]; };
    if (!S.noCeil) {
      const G0 = B._grp('brCeil');
      for (const r of S.regs) for (let j = Math.floor((r.z0 - oz) / BD + 1e-3); oz + j * BD < r.z1 - 0.01; j++) for (let i = Math.floor((r.x0 - ox) / BW + 1e-3); ox + i * BW < r.x1 - 0.01; i++) {
        if (gone.has(key(i, j))) continue;
        const X0 = ox + i * BW, Z0 = oz + j * BD, a = Math.max(r.x0, X0), b = Math.min(r.x1, X0 + BW), c = Math.max(r.z0, Z0), d = Math.min(r.z1, Z0 + BD), xm = (a + b) / 2, zm = (c + d) / 2;
        if (L.solid(a + 0.1, c + 0.1) && L.solid(b - 0.1, c + 0.1) && L.solid(b - 0.1, d - 0.1) && L.solid(a + 0.1, d - 0.1) && L.solid(xm, zm)) continue;
        const h = hsh(X0, Z0, 21 + sd), h2 = hsh(X0, Z0, 22 + sd), whole = b - a > BW - 0.02 && d - c > BD - 0.02, bare = whole && [[a, c], [b, c], [b, d], [a, d]].every(([x, z]) => !L.solid(x + (x < xm ? -0.3 : 0.3), z + (z < zm ? -0.3 : 0.3)));
        // (a board gone: a dark hole into nothing, the board pushed askew over half of it)
        if (bare && h < 0.0016 * dirt) { hole(w, a, y0 + H1, c, b, d, mul(ceilC(L.back(xm, zm)), 0.8), h2); continue; }
        const id = h < 1 - 0.034 * dirt ? (h2 < 0.5 ? 0 : 1) : h2 < 0.55 ? 2 : 3, tn = Math.floor(hsh(X0, Z0, 23) * 4), uv = (x, z) => { let fx = (x - X0) / BW, fz = (z - Z0) / BD; if (tn & 1) fx = 1 - fx; if (tn & 2) fz = 1 - fz; return [((id & 1) + fx) / 2, ((id >> 1) + fz) / 2]; };
        const k = 1 + (0.2 * (hsh(X0, Z0, 24) - 0.5) + 0.1 * (drift(xm, zm, 25) - 0.5)) * LOOK.stain, C = [[a, c], [b, c], [b, d], [a, d]];
        // (now and then one that has come out of its frame at an end and hangs a hand's breadth)
        const sag = bare && h > 0.9965 && dirt > 0.3 ? 0.05 + h2 * 0.06 : 0;
        quad(G0, C.map(([x, z]) => [x, y0 + H1 - (sag && z > zm ? sag : 0), z]), [0, -1, 0], C.map(([x, z]) => uv(x, z)), C.map(([x, z]) => boardC(x, z, L.back(Math.min(r.x1 - 0.05, Math.max(r.x0 + 0.05, x)), Math.min(r.z1 - 0.05, Math.max(r.z0 + 0.05, z))), k)));
        if (sag) quad(B._grp('brDark'), [[a, y0 + H1 - 0.001, zm], [b, y0 + H1 - 0.001, zm], [b, y0 + H1 - 0.001, d], [a, y0 + H1 - 0.001, d]], [0, -1, 0], FACE_UV, [1, 1, 1]);
      }
    }
    // ---- the lamps: a frame flush with the boards, the milky cover a little up in it; the failing ones apart (flicker)
    const GL = B._grp('brLamp'), bad = [], hum = w.hum || (w.hum = []);
    for (const l of S.lamps) {
      if (l.ghost) continue;   // (light that falls in from a place beside this one)
      const x = l.x, z = l.z, r1 = BW / 2, r0 = r1 - 0.045, y = y0 + H1, b = L.back(x, z), fr = mul(ceilC(b), l.s ? 1.7 : 1.05), deep = 0.028;
      for (const [xa, za, xb, zb] of [[x - r1, z - r1, x + r1, z - r0], [x - r1, z + r0, x + r1, z + r1], [x - r1, z - r0, x - r0, z + r0], [x + r0, z - r0, x + r1, z + r0]]) quad(GT, [[xa, y - 0.004, za], [xb, y - 0.004, za], [xb, y - 0.004, zb], [xa, y - 0.004, zb]], [0, -1, 0], [[xa / 2, za / 2], [xb / 2, za / 2], [xb / 2, zb / 2], [xa / 2, zb / 2]], fr);
      const inC = mul(fr, l.s ? 2.2 : 0.8); for (const [ax, az, bx, bz, nx, nz] of [[x - r0, z - r0, x + r0, z - r0, 0, 1], [x - r0, z + r0, x + r0, z + r0, 0, -1], [x - r0, z - r0, x - r0, z + r0, 1, 0], [x + r0, z - r0, x + r0, z + r0, -1, 0]]) quad(GT, [[ax, y - 0.004, az], [bx, y - 0.004, bz], [bx, y + deep, bz], [ax, y + deep, az]], [nx, 0, nz], FACE_UV, inC);
      if (l.s === 2) { bad.push({ x, y: y + deep, z, r: r0 }); }
      else { const h = hsh(x, z, 31), on = mul(TUNE.on, 0.93 + 0.12 * h), c = l.s ? [on[0], on[1] * (0.97 + 0.05 * h), on[2] * (0.8 + 0.4 * h)] : mul(TUNE.off, 0.55 + 0.9 * Math.min(1, b)), t = hsh(x, z, 32) < 0.5; quad(GL, [[x - r0, y + deep, z - r0], [x + r0, y + deep, z - r0], [x + r0, y + deep, z + r0], [x - r0, y + deep, z + r0]], [0, -1, 0], t ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[1, 1], [0, 1], [0, 0], [1, 0]], c); }
      if (l.s && S.lit !== false) {
        const hm = { x, y: y - 0.05, z, k: l.s, v: 1 }; hum.push(hm);
        const big = Math.max(1, H1 / 3.6); w.addLight(x, y + 0.08, z, { flame: 0, emit: false, steady: true, intensity: TUNE.lamp * Math.min(9, big * big) * (l.s === 2 ? 1.2 : 1), range: TUNE.range * big, color: '#fff0cc', prio: l.s === 2 ? 0.9 : 0.8 });
        w.lightSources[w.lightSources.length - 1].brs = l.s;
        if (l.s === 2) { const q = bad[bad.length - 1]; q.hum = hm; q.src = w.lightSources[w.lightSources.length - 1]; q.I = q.src.intensity; }
      }
    }
    if (bad.length) flicker(w, bad);
    if (dirt > 0) marks(w, S, L, dirt);
    return L;
  }
  // a board gone from the ceiling: what is over it, near and black, and the board lying across one end
  function hole(w, x0, y, z0, x1, z1, c, h) {
    const G0 = w.batch._grp('brDark'), GC0 = w.batch._grp('brCeil'), d = 0.42, D = [0.9, 0.9, 0.9];
    quad(G0, [[x0, y + d, z0], [x1, y + d, z0], [x1, y + d, z1], [x0, y + d, z1]], [0, -1, 0], FACE_UV, D);
    for (const [ax, az, bx, bz, nx, nz] of [[x0, z0, x1, z0, 0, 1], [x0, z1, x1, z1, 0, -1], [x0, z0, x0, z1, 1, 0], [x1, z0, x1, z1, -1, 0]]) quad(G0, [[ax, y, az], [bx, y, bz], [bx, y + d, bz], [ax, y + d, az]], [nx, 0, nz], FACE_UV, D);
    const t = 0.10 + h * 0.16, s = 0.35 + h * 0.2, cx = (x0 + x1) / 2 + s, cz = (z0 + z1) / 2, C = Math.cos(t), S = Math.sin(t), p = (u, v) => [cx + u * C - v * S, y + 0.03 + (u < 0 ? 0.10 : 0), cz + u * S + v * C];
    quad(GC0, [p(-BW / 2, -BD / 2), p(BW / 2, -BD / 2), p(BW / 2, BD / 2), p(-BW / 2, BD / 2)], [0, -1, 0], [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]], mul(c, 0.6));
  }

  // ---- the failing lamps: steady for some seconds, then a stutter of half a second or so, now and then dark for a breath after it. Each in
  // its own time; the cover's brightness, the moving light under it and what the sound reads (w.hum's v) go together. The light laid on
  // the floor and the walls does not change: a room never goes dark
  const spasm = (s, t) => {
    const T = 3.6 + hsh(s, 1, 41) * 5.5, u = t / T + hsh(s, 2, 42), k = Math.floor(u), q = (u - k) * T, len = 0.35 + hsh(s, k, 43) * 0.9, dead = hsh(s, k, 44) < 0.28 ? 0.5 + hsh(s, k, 45) * 1.1 : 0;
    if (q < len) { const r = hsh(s + Math.floor(q * 21) * 0.37, k, 46); return r < 0.42 ? 0.05 : r < 0.58 ? 0.38 : 0.95; }
    if (q < len + dead) return 0.04;
    return q < len + dead + 0.12 ? 0.6 : 0.9 + 0.06 * Math.sin(t * 9 + s);
  };
  function flicker(w, L) {
    w.deferred.push((grp) => {
      const g = gk('coverG', () => { const q = new THREE.PlaneGeometry(1, 1); q.rotateX(Math.PI / 2); return q; }), im = new THREE.InstancedMesh(g, gk('lampF', () => w.mats.brLamp.clone()), L.length), m = new THREE.Matrix4(), c = new THREE.Color();
      const col = (v) => c.setRGB(TUNE.off[0] + (TUNE.on[0] - TUNE.off[0]) * v, TUNE.off[1] + (TUNE.on[1] * 0.97 - TUNE.off[1]) * v, TUNE.off[2] + (TUNE.on[2] * 0.85 - TUNE.off[2]) * v);
      L.forEach((q, i) => { q.s = Math.round(q.x * 7 + q.z * 13); m.makeScale(q.r * 2, 1, q.r * 2); m.setPosition(q.x, q.y, q.z); im.setMatrixAt(i, m); im.setColorAt(i, col(1)); q.v = 1; });
      im.name = 'brFlicker'; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; im.matrixAutoUpdate = false;
      let last = -1;
      im.onBeforeRender = () => {
        const t = G.game && G.game.time != null ? G.game.time : performance.now() / 1000; if (t === last) return; last = t;
        for (let i = 0; i < L.length; i++) { const q = L[i], v = spasm(q.s, t); if (Math.abs(v - q.v) < 0.015) continue; q.v = v; im.setColorAt(i, col(v)); im.instanceColor.needsUpdate = true; if (q.hum) q.hum.v = v; if (q.src) q.src.intensity = q.I * v; }
      };
      grp.add(im);
    });
  }

  // ---- marks on the paper, the carpet and the boards, by place; sockets low on the walls
  function mark(w, k, c, ux, uy, n, col, turn) { (w._brMk || (w._brMk = [])).push([k, c, ux, uy, n, col, turn]); }
  // (plaster and the back of the paper: paler than the paper and less yellow)
  const bare = (c) => [c[0] * 1.12, c[1] * 1.22, c[2] * 1.75];
  // the strip that hangs from the foot of a bared place: over a small fold, down, and out again at its end. at(u, y, o) as the wall has it
  function curl(w, at, n, X, a, b, y0, len, cb, cw, k) {
    if (len < 0.16) return; const GB = w.batch._grp('brPlain'), GP = w.batch._grp('brWall'), L = Math.min(len, 0.35 + k * 0.7), N = 9, P = [];
    const prof = [[0.006, 0], [0.026, 0.018], [0.052, 0.008], [0.062, -0.03]]; for (let i = 1; i <= N - 4; i++) { const t = i / (N - 4); prof.push([0.062 - 0.03 * Math.sin(t * 2.4) + Math.max(0, t - 0.62) * (0.16 + k * 0.12), -0.03 - (L - 0.03) * (t < 0.8 ? t : 0.8 + (t - 0.8) * 0.55)]); }
    prof.forEach(([o, y], i) => { const t = i / (prof.length - 1), s = (hsh(k * 90, i, 62) - 0.5) * 0.05 * t; P.push([at(a + 0.01 + t * 0.03 * k, y0 + y, o), at(b - 0.01 - t * (0.05 + 0.10 * k) + s, y0 + y + (hsh(k * 90, i, 63) - 0.5) * 0.02 * t, o + 0.02 * t * k)]); });
    for (let i = 0; i + 1 < P.length; i++) {
      const dy = prof[i + 1][1] - prof[i][1], dn = prof[i + 1][0] - prof[i][0], l = Math.hypot(dy, dn) || 1, no = -dy / l, ny = dn / l, nn = [n[0] * no, ny, n[2] * no], sh = 0.86 + 0.2 * Math.max(0, ny) + 0.12 * (no > 0 ? no : -0.5), q = [P[i][0], P[i][1], P[i + 1][1], P[i + 1][0]], v = (j) => prof[j][1] / 2, uv = [[0, v(i)], [(b - a) / 2, v(i)], [(b - a) / 2, v(i + 1)], [0, v(i + 1)]];
      quad(GB, q, nn, uv, mul(cb, sh)); quad(GP, q, [-nn[0], -nn[1], -nn[2]], uv.map(([x, y]) => [x * 2 / PAPER, y * 2 / PAPER]), mul(cw, 0.62));
    }
  }
  function marks(w, S, L, dirt) {
    const H1 = S.H, y0 = S.y0 || 0, sd = S.seed || 0;
    for (const Fc of L.faces) {
      if (Fc.t === 'o') continue;
      const X = Fc.ax === 'x', n = X ? [Fc.n, 0, 0] : [0, 0, Fc.n], len = Fc.b - Fc.a, at = (u, y, o) => (X ? [Fc.at + Fc.n * o, y0 + y, u] : [u, y0 + y, Fc.at + Fc.n * o]), e = X ? -Fc.n : Fc.n;
      const lay = (k, u, y, sx, sy, o) => { sx = Math.min(sx, len - 0.06); if (sx < 0.3) return; const uc = Math.min(Fc.b - sx / 2 - 0.02, Math.max(Fc.a + sx / 2 + 0.02, u)), q = onFace(L, Fc, uc, y); const c = wallC(q.f, q.b, y / H1), turn = hsh(uc, y, 60) < 0.5; mark(w, k, at(uc, y, o || 0.004), X ? [0, 0, e * sx / 2] : [e * sx / 2, 0, 0], [0, sy / 2, 0], n, k === 1 ? bare(c) : c, turn);
        if (k === 1) curl(w, (u, y, o) => at(uc + (turn ? -1 : 1) * (e > 0 ? 1 : -1) * u, y, o), n, X, (64 - 128) / 256 * sx, (188 - 128) / 256 * sx, y - sy / 2, Math.min(sy * 0.8, y - sy / 2 - SKIRT - 0.12), bare(c), c, hsh(uc, y, 61)); };
      for (let s = 0, u = Fc.a; u < Fc.b - 0.4; u += 2.6, s++) {
        const uc = u + hsh(u, Fc.at, 51 + sd) * Math.min(2.6, Fc.b - u), h = hsh(u + 0.31, Fc.at, 52 + sd + Fc.n), r = hsh(u, Fc.at, 53 + Fc.n), top = H1 > 5 ? 1.4 : 1;
        if (h < 0.10 * dirt) { const hh = (1.1 + r * 1.3) * top; lay(0, uc, H1 - 0.05 - hh / 2, 0.9 + r * 1.1, hh); }
        else if (h < 0.135 * dirt) { if (Fc.t === 'c' || Fc.y) continue; const hh = (0.7 + r * 1.1) * top; lay(1, uc, H1 - 0.05 - hh / 2, 0.9 + r * 0.5, hh, 0.006); }
        else if (h < 0.20 * dirt) lay(5, uc, 1.05 + r * 0.2, 1.4 + r, 0.8);
        else if (h < 0.255 * dirt) lay(6, uc, SKIRT + 0.36 + r * 0.1, 0.9 + r * 0.8, 0.8);
        else if (h < 0.28 * dirt) lay(7, uc, 1.55 + r * 0.15, 0.6 + r * 0.35, 0.75 + r * 0.25);
        // (a socket)
        if (hsh(u, Fc.at, 54 + Fc.n) < 0.035 && len > 1.6 && Fc.t !== 'p' && Fc.t !== 'c') socket(w, Math.min(Fc.b - 0.5, Math.max(Fc.a + 0.5, uc)), Fc, at, n, L);
      }
    }
    // the floor and the boards
    for (const r of S.regs) for (let z = r.z0 + 2; z < r.z1 - 1; z += 5) for (let x = r.x0 + 2; x < r.x1 - 1; x += 5) {
      const h = hsh(x, z, 55 + sd), px = x + (hsh(x, z, 56) - 0.5) * 3.4, pz = z + (hsh(x, z, 57) - 0.5) * 3.4, s = 0.8 + hsh(x, z, 58) * 1.3, a = hsh(x, z, 59) * 6.28;
      if (px < r.x0 + 1 || pz < r.z0 + 1 || px > r.x1 - 1 || pz > r.z1 - 1) continue;
      const free = (R) => { for (let k = 0; k < 8; k++) if (!L.clear(px + Math.cos(k * 0.785) * R, pz + Math.sin(k * 0.785) * R)) return false; return L.clear(px, pz); };
      const flat = (k, y, ny, c, R) => mark(w, k, [px, y, pz], [Math.cos(a) * R, 0, Math.sin(a) * R], [-Math.sin(a) * R, 0, Math.cos(a) * R], [0, ny, 0], c, false);
      if (h < 0.42 * dirt) { const R = h < 0.2 * dirt ? s : s * 1.2; if (free(R)) { const q = L.at(px, pz); flat(h < 0.2 * dirt ? 2 : 3, y0 + 0.004, 1, floorC(q.f, q.b), R); } }
      else if (h > 1 - 0.10 * dirt) { const R = 0.5 + s * 0.4; if (free(R) && !S.lamps.some((l) => Math.abs(l.x - px) < R + 0.7 && Math.abs(l.z - pz) < R + 0.7)) flat(4, y0 + H1 - 0.006, -1, mul(ceilC(L.back(px, pz)), 1.1), R); }
    }
  }
  function socket(w, u, Fc, at, n, L) {
    const q = onFace(L, Fc, u, 0.32), c = mul(wallC(q.f, q.b, 0.1), 1.02), GT = w.batch._grp('brTrim'), GD = w.batch._grp('brDark'), y = 0.32, hw = 0.036, hh = 0.058, o = 0.007;
    const rect = (G0, a, b, ya, yb, d, k) => quad(G0, [at(u + a, ya, d), at(u + b, ya, d), at(u + b, yb, d), at(u + a, yb, d)], n, [[a, ya], [b, ya], [b, yb], [a, yb]], k);
    rect(GT, -hw, hw, y - hh, y + hh, o, c);
    const up = (ya, ny, k) => quad(GT, [at(u - hw, ya, 0), at(u + hw, ya, 0), at(u + hw, ya, o), at(u - hw, ya, o)], [0, ny, 0], FACE_UV, mul(c, k)); up(y + hh, 1, 1.1); up(y - hh, -1, 0.5);
    for (const s of [-1, 1]) { const m = [Fc.ax === 'x' ? 0 : s, 0, Fc.ax === 'x' ? s : 0]; quad(GT, [at(u + s * hw, y - hh, 0), at(u + s * hw, y - hh, o), at(u + s * hw, y + hh, o), at(u + s * hw, y + hh, 0)], m, FACE_UV, mul(c, 0.8)); }
    for (const dy of [-0.024, 0.024]) for (const s of [-1, 1]) rect(GD, s * 0.0065 - 0.0012, s * 0.0065 + 0.0012, y + dy - 0.004, y + dy + 0.005, o + 0.001, [1, 1, 1]);
  }
  function flushMarks(w) {
    if (!w._brSelf) { w._brSelf = true; selfShade(w); }
    const L = w._brMk; w._brMk = null; if (!L || !L.length) return;
    const A = L.length * 4, p = new Float32Array(A * 3), nn = new Float32Array(A * 3), uv = new Float32Array(A * 2), cc = new Float32Array(A * 4), ix = [];
    L.forEach(([k, c, ux, uy, n, col, turn], q) => {
      const v0 = k < 4 ? 0.5 : 0, u0 = (k % 4) / 4, b = q * 4, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      C.forEach(([s, t], i) => { const o = (b + i) * 3; for (let a = 0; a < 3; a++) { p[o + a] = c[a] + ux[a] * s + uy[a] * t; nn[o + a] = n[a]; cc[(b + i) * 4 + a] = col[a]; } cc[(b + i) * 4 + 3] = k === 1 ? 1 : LOOK.faint; uv[(b + i) * 2] = u0 + ((turn ? -s : s) + 1) / 8; uv[(b + i) * 2 + 1] = v0 + (t + 1) / 4; });
      const out = (ux[1] * uy[2] - ux[2] * uy[1]) * n[0] + (ux[2] * uy[0] - ux[0] * uy[2]) * n[1] + (ux[0] * uy[1] - ux[1] * uy[0]) * n[2] > 0;
      if (out) ix.push(b, b + 1, b + 2, b, b + 2, b + 3); else ix.push(b, b + 2, b + 1, b, b + 3, b + 2);
    });
    w.deferred.push((grp) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(cc, 4)); g.setIndex(ix); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, gk('markMat', () => new THREE.MeshStandardMaterial({ map: markTex(), transparent: true, depthWrite: false, roughness: 0.92, metalness: 0, envMapIntensity: 0.35, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
      m.name = 'brMarks'; m.castShadow = false; m.receiveShadow = true; m.renderOrder = 1; grp.add(m);
    });
  }

  // ================================================================ things left behind
  const MM = (x, y, z, rx, ry, rz, s) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')), V(s || 1, s || 1, s || 1));
  const tp = (m, x, y, z) => { const e = m.elements; return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; };
  const tn = (m, x, y, z) => { const e = m.elements, a = e[0] * x + e[4] * y + e[8] * z, b = e[1] * x + e[5] * y + e[9] * z, c = e[2] * x + e[6] * y + e[10] * z, L = Math.hypot(a, b, c) || 1; return [a / L, b / L, c / L]; };
  // a box in m's own space; uv: metres a tile; tint, darker toward the ground it stands on (g: how high that reaches, 0: not at all)
  function bxm(B, m, mk, x0, y0, z0, x1, y1, z1, o) {
    o = o || {}; const G0 = B._grp(mk), s = 1 / (o.uv || 1), t = o.tint || [1, 1, 1], sk = o.skip || '', gr = o.g ?? 0.4, c = (y) => mul(t, gr ? 0.66 + 0.34 * Math.min(1, Math.max(0, y / gr)) : 1), uo = o.uo || 0;
    const f = (k, n, p, uv) => { if (sk.includes(k)) return; quad(G0, p.map((q) => tp(m, q[0], q[1], q[2])), tn(m, n[0], n[1], n[2]), p.map((q) => { const a = uv(q); return [a[0] * s + uo, a[1] * s]; }), p.map((q) => mul(c(q[1]), n[1] < 0 ? 0.6 : 1))); };
    f('e', [1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], (q) => [-q[2], q[1]]); f('w', [-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], (q) => [q[2], q[1]]);
    f('s', [0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], (q) => [q[0], q[1]]); f('n', [0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], (q) => [-q[0], q[1]]);
    f('t', [0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], (q) => [q[0], -q[2]]); f('b', [0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], (q) => [q[0], q[2]]);
  }
  // a tube from a to b in m's own space
  const _y = new THREE.Vector3(0, 1, 0);
  function tube(B, m, mk, a, b, r, tint, seg) { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length() || 1e-4; const q = new THREE.Quaternion().setFromUnitVectors(_y, d.multiplyScalar(1 / L)), t = new THREE.Matrix4().compose(V((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, V(r, L, r)); B.geo(mk, gk('cyl' + (seg || 8), () => new THREE.CylinderGeometry(1, 1, 1, seg || 8, 1, false)), m.clone().multiply(t), { tint: tint || [1, 1, 1] }); }
  // the light that lies where a thing stands
  // (lightOn: the colour a papered face standing at (x, y, z), turned to (nx, nz), would have there)
  const lightOn = (w, x, y, z, nx, nz) => { const L = w._brL; if (!L) return wallC(0.3, 0.7, 0.4); const q = L.on(x, y, z, nx, nz); return wallC(q.f, q.b, Math.min(1, Math.max(0, y / L.H))); };
  const lightAt = (w, x, z) => { const L = w._brL; if (!L) return [1, 0.95, 0.85]; const q = L.at(x, z); return floorC(q.f * 0.92, q.b); };
  const tint = (c, k) => [c[0] * k[0], c[1] * k[1], c[2] * k[2]];
  // a thing of its own (it breaks, or is made as the game goes on): drawn by fn(B, m, light) into a group at (x, y, z)
  const thing = (w, x, y, z, ry, fn) => { const B = new G.Batch(); fn(B, MM(0, 0, 0), lightAt(w, x, z)); const g = new THREE.Group(); for (const m of B.build(w.mats, g, true, null)) m.receiveShadow = true; g.position.set(x, y, z); g.rotation.y = ry || 0; return g; };

  // ---- a carton, w by h by d, its foot at 0: taped shut, or open with its flaps out
  function carton(B, m, wd, h, d, c, o) {
    o = o || {}; const a = wd / 2, b = d / 2, k = o.k || 0, tone = tint([0.93 + 0.14 * k, 0.92 + 0.12 * k, 0.9 + 0.1 * k], c), S = { uv: 0.8, tint: tone, uo: k * 3.7 };
    bxm(B, m, 'brCard', -a, 0, -b, a, h, b, Object.assign({ skip: o.open ? 'bt' : 'b' }, S));
    const tape = tint([0.72, 0.56, 0.34], c), q = (p, n, col, mk) => quad(B._grp(mk || 'brPlas'), p.map((v) => tp(m, v[0], v[1], v[2])), tn(m, n[0], n[1], n[2]), FACE_UV, col);
    if (o.open) {
      const in1 = mul(tone, 0.5), e = 0.004; for (const [p, n] of [[[[-a + e, 0.02, b - e], [a - e, 0.02, b - e], [a - e, h, b - e], [-a + e, h, b - e]], [0, 0, -1]], [[[-a + e, 0.02, -b + e], [a - e, 0.02, -b + e], [a - e, h, -b + e], [-a + e, h, -b + e]], [0, 0, 1]], [[[a - e, 0.02, -b + e], [a - e, 0.02, b - e], [a - e, h, b - e], [a - e, h, -b + e]], [-1, 0, 0]], [[[-a + e, 0.02, -b + e], [-a + e, 0.02, b - e], [-a + e, h, b - e], [-a + e, h, -b + e]], [1, 0, 0]], [[[-a, 0.02, -b], [a, 0.02, -b], [a, 0.02, b], [-a, 0.02, b]], [0, 1, 0]]]) q(p, n, in1, 'brCard');
      // (the flaps: two sides each)
      const fl = [[[-a, b], [a, b], 0, 1, 0.5 + k * 0.5], [[-a, -b], [a, -b], 0, -1, 0.9 - k * 0.4], [[a, -b], [a, b], 1, 0, 0.35 + k * 0.6], [[-a, -b], [-a, b], -1, 0, 1.1 - k * 0.5]], L = Math.min(a, b) * 0.95;
      for (const [p, r, nx, nz, t] of fl) { const dx = nx * Math.cos(t) * L, dy = -Math.sin(t) * L * 0.55 + 0.0, dz = nz * Math.cos(t) * L, P4 = [[p[0], h, p[1]], [r[0], h, r[1]], [r[0] + dx, h + dy, r[1] + dz], [p[0] + dx, h + dy, p[1] + dz]], u = [nx * Math.sin(t), Math.cos(t), nz * Math.sin(t)]; q(P4, u, tone, 'brCard'); q(P4.map((v) => [v[0] - u[0] * 0.004, v[1] - u[1] * 0.004, v[2] - u[2] * 0.004]), [-u[0], -u[1], -u[2]], mul(tone, 0.6), 'brCard'); }
    } else {
      const t = 0.03, e = 0.0025, dn = Math.min(0.1, h * 0.3); q([[-a - e, h + e, -t], [a + e, h + e, -t], [a + e, h + e, t], [-a - e, h + e, t]], [0, 1, 0], tape); for (const s of [-1, 1]) q([[s * (a + e), h - dn, -t], [s * (a + e), h - dn, t], [s * (a + e), h + e, t], [s * (a + e), h + e, -t]], [s, 0, 0], tape);
      if (h > 0.24) for (const s of k > 0.5 ? [1] : [1, -1]) { const y = h * 0.3, hw = Math.min(0.17, a * 0.6), z = s * (b + 0.002), ox = (k - 0.5) * a * 0.5; quad(B._grp('brPrint'), [[ox - hw * s, y, z], [ox + hw * s, y, z], [ox + hw * s, y + hw, z], [ox - hw * s, y + hw, z]].map((v) => tp(m, v[0], v[1], v[2])), tn(m, 0, 0, s), FACE_UV, c); }
    }
  }
  // (what stands in a crate's place: cartons in a stack that fills it, s a side)
  function cartons(B, m, s, c, k) {
    const j = (n) => (hsh(k * 10, n, 71) - 0.5) * 0.05, h = (n) => hsh(k * 10, n, 72);
    if (k < 0.36) { carton(B, m, s * 0.96, s * 0.56, s * 0.92, c, { k: h(1) }); carton(B, m.clone().multiply(MM(j(1), s * 0.56, j(2), 0, j(3) * 3, 0)), s * 0.72, s * 0.42, s * 0.7, c, { k: h(2), open: h(3) < 0.3 }); }
    else if (k < 0.7) { for (const e of [-1, 1]) carton(B, m.clone().multiply(MM(0, 0, e * s * 0.245, 0, 0, 0)), s * 0.96, s * 0.46, s * 0.47, c, { k: h(4 + e) }); carton(B, m.clone().multiply(MM(j(4), s * 0.46, j(5), 0, Math.PI / 2 + j(6) * 2, 0)), s * 0.9, s * 0.5, s * 0.62, c, { k: h(6) }); }
    else { carton(B, m, s * 0.96, s * 0.7, s * 0.96, c, { k: h(7), open: h(8) < 0.5 }); if (h(8) >= 0.5) carton(B, m.clone().multiply(MM(j(7) * 2, s * 0.7, j(8) * 2, 0, j(9) * 5, 0)), s * 0.66, s * 0.27, s * 0.5, c, { k: h(9) }); }
  }
  // ---- a folding chair, unfolded (lean 0) or shut and stood against something
  function chair(B, m, c, o) {
    o = o || {}; const st = tint([0.50, 0.47, 0.41], c), pad = tint([0.34, 0.25, 0.17], c), a = 0.205, T = (p, q, r) => tube(B, m, 'brPlas', p, q, r || 0.0115, st);
    if (o.shut) { for (const s of [-1, 1]) { T([s * a, 0.01, 0], [s * a, 0.92, 0]); T([s * (a - 0.03), 0.01, 0.045], [s * (a - 0.03), 0.62, 0.02]); } T([-a, 0.92, 0], [a, 0.92, 0]); T([-a, 0.12, 0], [a, 0.12, 0], 0.008); bxm(B, m, 'brPlas', -a + 0.02, 0.66, -0.012, a - 0.02, 0.86, 0.012, { tint: pad, g: 0 }); bxm(B, m, 'brPlas', -a + 0.045, 0.2, 0.03, a - 0.045, 0.56, 0.055, { tint: pad, g: 0 }); return; }
    for (const s of [-1, 1]) { T([s * a, 0.01, 0.23], [s * a, 0.82, -0.2]); T([s * (a - 0.028), 0.01, -0.25], [s * (a - 0.028), 0.45, 0.17]); T([s * a, 0.008, 0.21], [s * a, 0.008, 0.25], 0.016); }
    T([-a, 0.82, -0.2], [a, 0.82, -0.2]); T([-a, 0.17, 0.145], [a, 0.17, 0.145], 0.008); T([-a + 0.03, 0.12, -0.145], [a - 0.03, 0.12, -0.145], 0.008);
    bxm(B, m, 'brPlas', -a + 0.012, 0.44, -0.17, a - 0.012, 0.47, 0.21, { tint: pad, g: 0 }); bxm(B, m.clone().multiply(MM(0, 0.72, -0.148, -0.48, 0, 0)), 'brPlas', -a + 0.012, -0.09, -0.012, a - 0.012, 0.09, 0.012, { tint: pad, g: 0 });
  }
  // ---- a steel desk with a veneer top, 1.2 by 0.65, 0.73 high; the drawers under its right end
  function desk(B, m, c) {
    const st = tint([0.60, 0.565, 0.47], c), dk = mul(st, 0.45), box = (mk, a, b, d, e, f, h, o) => bxm(B, m, mk, a, b, d, e, f, h, o);
    box('brDesk', -0.6, 0.70, -0.325, 0.6, 0.73, 0.325, { uv: 1.6, tint: c, g: 0 }); box('brPlas', -0.602, 0.699, -0.327, 0.602, 0.7, 0.327, { tint: tint([0.2, 0.17, 0.12], c), g: 0 });
    box('brSteel', -0.585, 0.02, -0.29, -0.555, 0.70, 0.29, { uv: 2, tint: st }); box('brSteel', 0.17, 0.09, -0.29, 0.585, 0.70, 0.28, { uv: 2, tint: st }); box('brSteel', -0.555, 0.28, -0.27, 0.17, 0.70, -0.25, { uv: 2, tint: mul(st, 0.9) });
    for (const x of [0.19, 0.55]) for (const z of [-0.27, 0.25]) box('brPlas', x, 0, z, x + 0.025, 0.09, z + 0.025, { tint: dk, g: 0 }); box('brPlas', -0.6, 0, -0.29, -0.54, 0.02, 0.29, { tint: dk, g: 0 });
    let y = 0.11; for (const h of [0.27, 0.15, 0.13]) { box('brSteel', 0.18, y, 0.28, 0.575, y + h - 0.012, 0.293, { uv: 2, tint: mul(st, 1.06) }); box('brPlas', 0.31, y + h - 0.055, 0.293, 0.445, y + h - 0.042, 0.308, { tint: tint([0.42, 0.4, 0.36], c), g: 0 }); y += h; }
  }
  // ---- a tall can of cleaning fluid: a rounded body of milky plastic, ribs, a moulded grip, a cap (red: it burns), a label
  const loft = (secs, n) => {
    const p = [], ix = []; for (const [y, hx, hz, r] of secs) for (let i = 0; i < n * 4; i++) { const q = Math.floor(i / n), a = (q + (i % n) / (n - 1)) * Math.PI / 2, sx = q === 0 || q === 3 ? 1 : -1, sz = q < 2 ? 1 : -1; p.push(sx * (hx - r) + Math.cos(a) * r, y, sz * (hz - r) + Math.sin(a) * r); }
    const N = n * 4; for (let s = 0; s < secs.length - 1; s++) for (let i = 0; i < N; i++) { const a = s * N + i, b = s * N + (i + 1) % N, c = a + N, d = b + N; ix.push(a, c, b, b, c, d); }
    const top = p.length / 3; p.push(0, secs[secs.length - 1][0], 0); for (let i = 0; i < N; i++) ix.push((secs.length - 1) * N + i, top, (secs.length - 1) * N + (i + 1) % N);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.computeVertexNormals(); return g;
  };
  const canG = () => gk('can', () => loft([[0.0, 0.31, 0.29, 0.07], [0.03, 0.345, 0.325, 0.09], [0.2, 0.35, 0.33, 0.09], [0.215, 0.335, 0.315, 0.09], [0.235, 0.335, 0.315, 0.09], [0.25, 0.35, 0.33, 0.09], [0.72, 0.35, 0.33, 0.09], [0.735, 0.335, 0.315, 0.09], [0.755, 0.335, 0.315, 0.09], [0.77, 0.35, 0.33, 0.09], [0.88, 0.345, 0.325, 0.1], [0.95, 0.27, 0.25, 0.12], [0.975, 0.13, 0.13, 0.1], [0.98, 0.1, 0.1, 0.09]], 5));
  function can(B, m, c, hot, k) {
    const body = tint(hot ? [0.80, 0.77, 0.66] : [0.66, 0.72, 0.72], c), cap = tint(hot ? [0.62, 0.035, 0.02] : [0.05, 0.13, 0.36], c), q = (p, col) => quad(B._grp('brPlas'), p.map((v) => tp(m, v[0], v[1], v[2])), tn(m, 0, 0, 1), FACE_UV, col);
    B.geo('brPlas', canG(), m, { tint: body }); tube(B, m, 'brPlas', [0, 0.97, 0], [0, 1.08, 0], 0.092, cap, 16); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; tube(B, m, 'brPlas', [Math.cos(a) * 0.092, 0.985, Math.sin(a) * 0.092], [Math.cos(a) * 0.092, 1.07, Math.sin(a) * 0.092], 0.007, mul(cap, 0.8), 4); }
    for (const s of [-1, 1]) { tube(B, m, 'brPlas', [s * 0.19, 0.93, -0.09], [s * 0.19, 1.03, -0.05], 0.022, mul(body, 0.9)); tube(B, m, 'brPlas', [s * 0.19, 1.03, 0.05], [s * 0.19, 0.93, 0.09], 0.022, mul(body, 0.9)); tube(B, m, 'brPlas', [s * 0.19, 1.03, -0.06], [s * 0.19, 1.03, 0.06], 0.022, mul(body, 0.95)); }
    const z = 0.3325, ink = tint([0.09, 0.08, 0.07], c), red = tint([0.66, 0.05, 0.03], c), wh = tint([0.86, 0.84, 0.76], c); q([[-0.2, 0.30, z], [0.2, 0.30, z], [0.2, 0.69, z], [-0.2, 0.69, z]], wh); q([[-0.2, 0.62, z + 0.001], [0.2, 0.62, z + 0.001], [0.2, 0.69, z + 0.001], [-0.2, 0.69, z + 0.001]], hot ? red : tint([0.05, 0.15, 0.4], c));
    if (hot) { const y = 0.5, r = 0.088, d = (r2, e, col) => q([[0, y - r2, z + e], [r2, y, z + e], [0, y + r2, z + e], [-r2, y, z + e]], col); d(r, 0.001, red); d(r - 0.016, 0.002, wh); for (const [x, w2, h2] of [[-0.018, 0.022, 0.05], [0.0, 0.026, 0.078], [0.02, 0.02, 0.044]]) q([[x - w2 / 2, y - 0.038, z + 0.003], [x + w2 / 2, y - 0.038, z + 0.003], [x + w2 * 0.1, y - 0.038 + h2, z + 0.003], [x - w2 * 0.1, y - 0.038 + h2, z + 0.003]], ink); }
    else for (let i = 0; i < 3; i++) q([[-0.16, 0.54 - i * 0.045, z + 0.001], [0.02 + 0.13 * hsh(i, k * 9, 73), 0.54 - i * 0.045, z + 0.001], [0.02 + 0.13 * hsh(i, k * 9, 73), 0.556 - i * 0.045, z + 0.001], [-0.16, 0.556 - i * 0.045, z + 0.001]], ink);
    for (let i = 0; i < 2; i++) q([[-0.17, 0.365 - i * 0.03, z + 0.001], [0.1 + 0.07 * hsh(i, k * 9, 74), 0.365 - i * 0.03, z + 0.001], [0.1 + 0.07 * hsh(i, k * 9, 74), 0.374 - i * 0.03, z + 0.001], [-0.17, 0.374 - i * 0.03, z + 0.001]], ink);
  }
  // ---- a waste bin with its liner; a mop in its wringer bucket; the yellow board that stands on a wet floor; cartons folded flat
  function bin(B, m, c, s) { const g = gk('bin', () => new THREE.CylinderGeometry(0.29, 0.23, 0.8, 18, 1, true)), g2 = gk('binIn', () => { const q = new THREE.CylinderGeometry(0.27, 0.2, 0.5, 18, 1, true); q.scale(-1, 1, 1); q.computeVertexNormals(); return q; }), mm = m.clone().multiply(MM(0, 0, 0, 0, 0, 0, s)); B.geo('brPlas', g, mm.clone().multiply(MM(0, 0.4, 0)), { tint: tint([0.23, 0.22, 0.19], c) }); B.geo('brPlas', g2, mm.clone().multiply(MM(0, 0.54, 0)), { tint: tint([0.40, 0.39, 0.35], c) }); B.geo('brPlas', gk('binRim', () => { const q = new THREE.TorusGeometry(0.285, 0.016, 6, 20); q.rotateX(Math.PI / 2); return q; }), mm.clone().multiply(MM(0, 0.8, 0)), { tint: tint([0.62, 0.61, 0.55], c) }); B.geo('brPlas', gk('disc', () => { const q = new THREE.CircleGeometry(0.21, 14); q.rotateX(-Math.PI / 2); return q; }), mm.clone().multiply(MM(0, 0.36, 0)), { tint: tint([0.2, 0.19, 0.16], c) }); }
  function mopSet(B, m, c) {
    const ye = tint([0.78, 0.52, 0.05], c), gy = tint([0.3, 0.29, 0.26], c), wd = tint([0.58, 0.44, 0.26], c);
    bxm(B, m, 'brPlas', -0.27, 0.07, -0.18, 0.27, 0.40, 0.18, { tint: ye, skip: 't', g: 0.3 }); bxm(B, m, 'brPlas', -0.29, 0.39, -0.2, 0.29, 0.41, 0.2, { tint: mul(ye, 0.9), g: 0 }); bxm(B, m, 'brDark', -0.24, 0.411, -0.15, 0.02, 0.412, 0.15, { g: 0 });
    bxm(B, m, 'brPlas', 0.03, 0.40, -0.15, 0.25, 0.60, 0.15, { tint: mul(ye, 0.94), g: 0 }); tube(B, m, 'brPlas', [0.27, 0.5, 0.12], [0.32, 0.84, 0.12], 0.012, gy); for (const x of [-0.22, 0.22]) for (const z of [-0.15, 0.15]) tube(B, m, 'brPlas', [x, 0.035, z - 0.014], [x, 0.035, z + 0.014], 0.035, gy, 10);
    tube(B, m, 'brDesk', [-0.1, 0.34, 0.02], [-0.2, 1.46, -0.22], 0.0125, wd); for (let i = 0; i < 16; i++) { const a = i * 0.393; tube(B, m, 'brCard', [-0.1, 0.44, 0.015], [-0.11 + Math.cos(a) * 0.07, 0.395, 0.02 + Math.sin(a) * 0.07], 0.012, tint([0.86, 0.9, 0.95], c), 4); }
  }
  function wetBoard(B, m, c) {
    const ye = tint([0.80, 0.56, 0.05], c), ink = tint([0.06, 0.05, 0.04], c); for (const s of [-1, 1]) { const q = m.clone().multiply(MM(0, 0.62, 0, s * 0.24, 0, 0)); bxm(B, q, 'brPlas', -0.14, -0.62, s * 0.004 - 0.006, 0.14, 0.02, s * 0.004 + 0.006, { tint: ye, g: 0 }); const z = s * 0.0112, f = (p) => quad(B._grp('brPlas'), p.map((v) => tp(q, v[0], v[1], z)), tn(q, 0, 0, s), FACE_UV, ink); f([[-0.09, -0.36], [0.09, -0.36], [0.004, -0.2], [-0.004, -0.2]]); const g = (p) => quad(B._grp('brPlas'), p.map((v) => tp(q, v[0], v[1], z + s * 0.001)), tn(q, 0, 0, s), FACE_UV, ye); g([[-0.068, -0.347], [0.068, -0.347], [0.003, -0.224], [-0.003, -0.224]]); f([[-0.007, -0.31], [0.007, -0.31], [0.009, -0.26], [-0.009, -0.26]]); for (const y of [-0.42, -0.45]) f([[-0.09, y], [0.09, y], [0.09, y + 0.012], [-0.09, y + 0.012]]); }
  }
  function flats(B, m, c, k) { for (let i = 0; i < 5; i++) { const t = 0.16 + i * 0.012, q = m.clone().multiply(MM((hsh(k, i, 75) - 0.5) * 0.12, 0.004, 0.10 + i * 0.032, -t, 0, 0)), hw = 0.42 + hsh(k, i, 76) * 0.13, h = 0.72 + hsh(k, i, 77) * 0.3; bxm(B, q, 'brCard', -hw, 0, -0.004, hw, h, 0.004, { uv: 0.8, tint: mul(tint([0.96, 0.93, 0.9], c), 0.9 + 0.2 * hsh(k, i, 78)), uo: i * 0.31, g: 0.5 }); bxm(B, q, 'brCard', -0.002, 0, 0.0042, 0.002, h, 0.005, { tint: mul(c, 0.4), skip: 'ewtbn', g: 0 }); } }

  // ---------------------------------------------------------------- in place of what the other fields have (props.js): for the time a place of this
  // field is made. A brand, a brazier, a candle are light and fire: these rooms have their lamps, and nothing is lit. A crate is cartons,
  // a barrel a can of cleaning fluid (a red cap: it burns), an urn a waste bin. Chains, cloths, webs and bones are left out
  const PR0 = {}, noop = () => {};
  const own = (d, w0, n0, draw) => { w0.deferred.splice(n0); hookBreak(); d.brThing = true; w0.deferred.push((grp) => { const g = draw(); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); grp.add(g); d.mesh = g; }); return d; };
  function brCrate(w0, x, z, y, rng, s) { s = s || (rng ? rng.range(0.8, 1.05) : 0.92); const n0 = w0.deferred.length, d = PR0.crate(w0, x, z, y, null, s), k = hsh(x, z, 80); d.shards = 'brCard'; d.remains = flatLeft; return own(d, w0, n0, () => thing(w0, x, y || 0, z, 0, (B, m, c) => cartons(B, m, s, c, k))); }
  function brBarrel(w0, x, z, y, rng, explosive) { const n0 = w0.deferred.length, d = PR0.barrel(w0, x, z, y, null, explosive), k = hsh(x, z, 81); d.shards = 'brPlas'; d.remains = canLeft; d.brHot = !!explosive; return own(d, w0, n0, () => thing(w0, x, y || 0, z, Math.floor(k * 4) * Math.PI / 2 + (k * 7 % 1 - 0.5) * 0.3, (B, m, c) => can(B, m, c, !!explosive, k))); }
  function brUrn(w0, x, z, y, rng) { const n0 = w0.deferred.length, d = PR0.urn(w0, x, z, y, rng), s = (d.col.y1 - d.col.y0) / 0.85; d.shards = 'brPlas'; d.mat = 'wood'; d.surf = d.col.surf = 'wood'; return own(d, w0, n0, () => thing(w0, x, y || 0, z, 0, (B, m, c) => bin(B, m, c, s))); }
  // a chair that breaks: a crate's rules, its own size
  function brChair(w0, x, z, ry, tip) {
    const s = 0.5, n0 = w0.deferred.length, d = PR0.crate(w0, x, z, 0, null, s); d.hp = 14; d.shards = 'brPlas'; d.col.y1 = tip ? 0.5 : 0.84;
    return own(d, w0, n0, () => thing(w0, x, 0, z, ry, (B, m, c) => chair(B, tip ? m.clone().multiply(MM(0, 0.2, 0.3, -Math.PI / 2 + 0.02, 0, 0)) : m, c)));
  }
  // (what a broken thing leaves lying: on every screen that sees it break, coop/sync.js)
  const left = (d, fn) => { try { const w0 = G.world, g = thing(w0, d.pos.x, d.col ? d.col.y0 : 0, d.pos.z, hsh(d.pos.x, d.pos.z, 82) * 6, fn); g.name = 'brLeft'; w0.group.add(g); } catch (e) { /* (only looks) */ } };
  function flatLeft(d) { left(d, (B, m, c) => { for (let i = 0; i < 2; i++) { const q = m.clone().multiply(MM(i * 0.3 - 0.1, 0.012 + i * 0.012, i * 0.24, 0.02, i * 0.9, 0.03)); bxm(B, q, 'brCard', -0.42, 0, -0.3, 0.42, 0.006, 0.3, { uv: 0.8, tint: mul(c, 0.8), uo: i * 0.4, g: 0 }); bxm(B, q, 'brCard', -0.003, 0.006, -0.3, 0.003, 0.007, 0.3, { tint: mul(c, 0.35), g: 0 }); } }); }
  function canLeft(d) { left(d, (B, m, c) => { const q = m.clone().multiply(MM(0, 0.12, 0, Math.PI / 2, 0, 0)), b = tint(d.brHot ? [0.36, 0.33, 0.27] : [0.5, 0.54, 0.54], c); q.scale(V(0.95, 0.9, 0.36)); B.geo('brPlas', canG(), q, { tint: b }); tube(B, m, 'brPlas', [0.55, 0.02, 0.4], [0.55, 0.09, 0.4], 0.09, tint(d.brHot ? [0.5, 0.03, 0.02] : [0.05, 0.13, 0.36], c), 14); }); }
  const hookBreak = () => {
    const C = G.combat; if (!C || !C.breakDestructible || C.breakDestructible._br) return;
    const b0 = C.breakDestructible;
    C.breakDestructible = function (d) {
      if (!d || !d.brThing || !d.alive || !G.world) return b0.apply(this, arguments);
      const M = G.world.mats, has = Object.prototype.hasOwnProperty.call(M, 'wood'), wd = M.wood; M.wood = M[d.shards] || wd;
      try { b0.apply(this, arguments); } finally { if (has) M.wood = wd; else delete M.wood; }
      if (d.remains) d.remains(d);
    };
    C.breakDestructible._br = true;
  };
  // (a round column: a square one in paper, up to the ceiling)
  function brPillar(w0, x, z, y0, h, r) {
    const s = Math.max(0.35, (r || 0.4) * 1.05), top = Math.min(y0 + h, w0.ceilingY ?? 99), G0 = w0.batch._grp('brWall'), c = w0.addCollider(x - s, y0, z - s, x + s, top, z + s, { surf: 'wood' }); c.vis = true; c.noFire = true;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = lightAt(w0, x + nx * (s + 0.4), z + nz * (s + 0.4)), a = (u) => (nx ? [x + nx * s, z - nx * u] : [x + nz * u, z + nz * s]), A = a(-s), B = a(s); for (let i = 0; i < 4; i++) { const ya = y0 + (top - y0) * i / 4, yb = y0 + (top - y0) * (i + 1) / 4, q = (v) => mul(k, 0.62 - 0.2 * v / 4); quad(G0, [[A[0], ya, A[1]], [B[0], ya, B[1]], [B[0], yb, B[1]], [A[0], yb, A[1]]], [nx, 0, nz], [[0, ya / PAPER], [2 * s / PAPER, ya / PAPER], [2 * s / PAPER, yb / PAPER], [0, yb / PAPER]], [q(i), q(i), q(i + 1), q(i + 1)]); } }
    for (const [ya, yb, o] of [[y0, y0 + 0.16, 0.025], [top - 0.1, top, 0.02]]) bxm(w0.batch, MM(x, 0, z), 'brTrim', -s - o, ya, -s - o, s + o, yb, s + o, { uv: 2, tint: mul(lightAt(w0, x + s + 0.4, z), 0.7), g: 0 });
  }
  const SWAP = { torch: noop, pillarRound: brPillar, pillarSquare: (w0, x, z, y0, h, s) => brPillar(w0, x, z, y0, h, (s || 0.9) / 2), brazier: noop, candles: noop, chandelier: noop, chain: noop, banner: noop, web: noop, vines: noop, bones: noop, skull: noop, rug: noop, rubble: noop, crate: brCrate, barrel: brBarrel, urn: brUrn };
  const within = (fn) => { const PR = G.Props, was = {}; if (SWAP.busy) return fn(); for (const k in SWAP) { was[k] = PR[k]; if (!PR0[k]) PR0[k] = PR[k]; PR[k] = SWAP[k]; } PR0.crate = was.crate; PR0.barrel = was.barrel; PR0.urn = was.urn; Object.defineProperty(SWAP, 'busy', { value: true, configurable: true, enumerable: false }); try { return fn(); } finally { delete SWAP.busy; for (const k in was) PR[k] = was[k]; } };

  // ---------------------------------------------------------------- what climbs out of the ground (graves.js): here a place where the carpet has
  // torn open over nothing. The same rules, its light a dull yellow and only on the ground (one standing in
  // the hole would shut it like a lid); nothing stands up out of it to bump into
  const hookGraves = () => {
    const Gr = G.Graves; if (!Gr || !Gr.build || Gr.build._br) return; const b0 = Gr.build;
    Gr.build = function (w) {
      const r = b0.apply(this, arguments); if (!w || w.biome !== 'backroom') return r;
      for (const o of Gr.list || []) {
        for (const m of o.g.children) if (m.isMesh && m !== o.ring) m.visible = false;
        if (o.col) { const c = o.col; c.alive = false; o.col = null; if (w.navPatch) { w.navPatch(c.x0, c.z0, c.x1, c.z1); w._vn = null; } }
        const hg = thing(w, 0, 0.012, 0, 0, (B, m) => tear(B, m, lightAt(w, o.x, o.z), hsh(o.x, o.z, 90))); hg.position.set(0, 0.009, 0.15); hg.rotation.y = hsh(o.x, o.z, 90) * 6.283; hg.scale.setScalar(1 / 1.3); o.g.add(hg);
        o.wisp = [0.62, 0.5, 0.2]; o.glow.visible = false; o.ring.material.color.set(0xd0a840); o.ring.position.z = 0.15;
        o.say = '🕳️ 床の穴で何かがうごめいている… 範囲にとどまると敵が湧く';
      }
      return r;
    };
    Gr.build._br = true;
    // (the light about what climbs out of one: the lamps' yellow)
    const u0 = Gr.update; if (u0) Gr.update = function () { const r = u0.apply(this, arguments), w = G.world; if (w && w.biome === 'backroom') for (const e of (G.enemies && G.enemies.list) || []) { const a = e.graveAura; if (a && !a.br) { a.br = true; a.wisp = [0.62, 0.5, 0.2]; a.sp.material.color.set(0xb89a3c); a.ring.material.color.set(0xd0a840); } } return r; };
  };
  function tear(B, m, c, k) {
    const N = 13, G0 = B._grp('brPit'), GF = B._grp('brFloor'), GC0 = B._grp('brPlain'), at = (i) => HOLE[i % N];
    const p = (i, r, y) => tp(m, at(i)[0] * r, y, at(i)[1] * r);
    // (its sides: the cut edge of the floor, then a shaft that goes down out of the light; a black bottom)
    const CUT = [[0, 1, 0.62], [-0.05, 1, 0.5], [-0.0501, 1.03, 0.2], [-0.35, 1.03, 0.12], [-0.9, 1.03, 0.03], [-1.9, 1.03, 0]], cc = (v) => mul(c, v);
    for (let i = 0; i < N; i++) {
      const mx = at(i)[0] + at(i + 1)[0], mz = at(i)[1] + at(i + 1)[1], n = tn(m, -mx, 0, -mz);
      for (let q = 0; q < CUT.length - 1; q++) { const [y0, r0, v0] = CUT[q], [y1, r1, v1] = CUT[q + 1]; if (y0 - y1 < 0.01) continue; quad(G0, [p(i, r1, y1), p(i + 1, r1, y1), p(i + 1, r0, y0), p(i, r0, y0)], n, FACE_UV, [cc(v1), cc(v1), cc(v0), cc(v0)]); }
      const mid = tp(m, 0, -1.9, 0); quad(G0, [mid, p(i, 1.03, -1.9), p(i + 1, 1.03, -1.9), mid], [0, 1, 0], FACE_UV, [0, 0, 0]);
    }
    // (the carpet's torn tongues, turned up and back: its backing, then its pile)
    for (let i = 0; i < N; i++) { const t = 0.18 + hsh(k * 50, i, 93) * 0.22, h = 0.06 + hsh(k * 50, i, 94) * 0.16, mx = (at(i)[0] + at(i + 1)[0]) / 2, mz = (at(i)[1] + at(i + 1)[1]) / 2, l = Math.hypot(mx, mz), q = 1 - t * 0.25 / l, tip = tp(m, mx * q, h, mz * q), n1 = tn(m, -mx / l * 0.8, 0.6, -mz / l * 0.8), p0 = p(i, 1.06, 0.006), p1 = p(i + 1, 1.06, 0.006); quad(GC0, [p0, p1, tip, tip], n1, [[0, 0], [0.4, 0], [0.2, 0.3], [0.2, 0.3]], mul(c, 0.62)); quad(GF, [p0, p1, tip, tip], [-n1[0], Math.abs(n1[1]) * 0.4, -n1[2]], [[0, 0], [0.3, 0], [0.15, 0.2], [0.15, 0.2]], mul(c, 0.8)); }
  }

  // ================================================================ the area
  const DOOR = 3.0;   // how high the ways out are, under the wall over them
  // fn with nothing drawn: the shared builders (the gates of every field: levelgen.js perimeter) lay their boxes and set down what else
  // counts on them, and draw into nothing. Gives what they had put off to the end of the making
  const SILENT = new Proxy({}, { get: () => noop });
  function silent(w, fn) {
    const b = w.batch, df = w.deferred, vb = w.visBoxes.length, pv = w.paved ? w.paved.length : 0, ind = w.indoor, nd = LG._noDress;
    w.batch = SILENT; w.deferred = []; w.indoor = true; LG._noDress = true;
    try { fn(); return w.deferred; } finally { w.batch = b; w.deferred = df; w.visBoxes.length = vb; if (w.paved) w.paved.length = pv; if (ind === undefined) delete w.indoor; else w.indoor = ind; LG._noDress = nd; delete w._mason; }
  }
  // a box that stops you, its look drawn by paint: nothing to stand on (no fire laid on its top), a wall unless told
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, o) => { const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'wood', tag: o && o.tag }); c.vis = true; c.noFire = true; c.mk = 'brWall'; return c; };
  const ground = (w, x0, z0, x1, z1) => { const c = stop(w, x0, -14, z0, x1, 0, z1, 'cloth'); c.mk = 'brFloor'; return c; };
  function ceiling(w, x0, z0, x1, z1, y, main) { const c = stop(w, x0, y, z0, x1, y + 1.2, z1, 'stone'); c.vault = true; c.mk = 'brCeil'; attic(w, x0, z0, x1, z1, y + 1.2); if (main) w.ceilingY = y; return c; }
  // (the foes' grid takes a wall that runs up into a slab for ground as high as the slab's top, y: world.js navPatch. A second slab close over
  // it leaves no room to stand there, or a foe came in on the roof)
  function attic(w, x0, z0, x1, z1, y) { const c = stop(w, x0, y + 0.84, z0, x1, y + 2, z1, 'stone'); c.vault = true; return c; }
  // a roll-up shutter, wd wide and h high, its foot at 0, seen from +z: slats, a foot rail with its lift and lock
  function shutter(B, m, wd, h, c) {
    const st = tint([0.66, 0.61, 0.46], c), hw = wd / 2, n = Math.round((h - 0.1) / 0.09), s = (h - 0.1) / n, G0 = B._grp('brSteel'), P4 = (ya, za, yb, zb, k) => { const d = Math.hypot(yb - ya, zb - za), nn = tn(m, 0, -(zb - za) / d, (yb - ya) / d); quad(G0, [[-hw, ya, za], [hw, ya, za], [hw, yb, zb], [-hw, yb, zb]].map((v) => tp(m, v[0], v[1], v[2])), nn, [[0, ya / 2], [wd / 2, ya / 2], [wd / 2, yb / 2], [0, yb / 2]], mul(st, k * (0.7 + 0.3 * Math.min(1, ya / 0.5)))); };
    for (let i = 0; i < n; i++) { const y = 0.1 + i * s; P4(y, 0, y + s * 0.16, 0.016, 0.72); P4(y + s * 0.16, 0.016, y + s * 0.74, 0.02, 1); P4(y + s * 0.74, 0.02, y + s, 0, 1.06); }
    bxm(B, m, 'brSteel', -hw, 0, -0.03, hw, 0.1, 0.035, { uv: 2, tint: mul(st, 0.9), g: 0.2 }); for (const x of [-0.7, 0.7]) bxm(B, m, 'brPlas', x - 0.08, 0.035, 0.035, x + 0.08, 0.06, 0.06, { tint: tint([0.2, 0.19, 0.17], c), g: 0 }); tube(B, m, 'brPlas', [0, 0.05, 0.03], [0, 0.05, 0.043], 0.02, tint([0.4, 0.38, 0.32], c), 10);
    quad(G0, [[-hw, 0, -0.03], [hw, 0, -0.03], [hw, h, -0.03], [-hw, h, -0.03]].map((v) => tp(m, v[0], v[1], v[2])), tn(m, 0, 0, -1), [[0, 0], [2, 0], [2, 1], [0, 1]], mul(st, 0.7));
  }
  // the frame round a way through a wall at (x, z), hw half its width, facing n (+1: seen from +z): painted steel, a hand wide
  function frame(w, x, z, hw, h, n, y0) { const c = mul(lightAt(w, x, z + n * 0.8), 0.9), m = MM(x, y0 || 0, z, 0, n > 0 ? 0 : Math.PI, 0), o = { uv: 2, tint: tint([0.72, 0.68, 0.55], c), g: 0 }; for (const s of [-1, 1]) bxm(w.batch, m, 'brSteel', Math.min(s * hw, s * (hw + 0.09)), 0, -0.02, Math.max(s * hw, s * (hw + 0.09)), h + 0.09, 0.03, o); bxm(w.batch, m, 'brSteel', -hw, h, -0.02, hw, h + 0.09, 0.03, o); }
  // the gates: the boxes and the rules of every field's (perimeter), drawn as this field has them - a way out is an opening in the paper
  // with a shutter down in it, a bare corridor behind; the way in is a shutter that stays shut, or the lift's hall (arrival below).
  // Gives { rects: the piers either side of each, over, open: what paint needs to know, shut(): draws them, after paint }
  function gates(w, rng, W, D, h, o) {
    const n0 = w.colliders.length, got = silent(w, () => H.perimeter(w, rng, W, D, Object.assign({ beams: 0, walls: false, stub: 0, h: Math.max(8, h + 1) }, o)));
    for (let i = n0; i < w.colliders.length; i++) { const c = w.colliders[i]; c.vis = true; c.noFire = true; if (c.surf === 'stone') c.surf = c.y1 <= 0.01 && c.y0 < 0 && c.z0 >= -12.1 ? 'cloth' : 'wood'; }
    const cx = W / 2, cove = w.arrCove, R = { rects: [], over: [], open: [], ex: w.exits.slice() }, y = (o && o.southY) || 0;
    for (const e of R.ex) { for (const s of [-1, 1]) R.rects.push({ x0: Math.min(e.x + s * 2.6, e.x + s * 4.2), z0: 0, x1: Math.max(e.x + s * 2.6, e.x + s * 4.2), z1: 1.3, t: 'c' }); R.over.push({ x0: e.x - 2.5, z0: 0, x1: e.x + 2.5, z1: 0, y: DOOR }); }
    for (const s of [-1, 1]) R.rects.push({ x0: Math.min(cx + s * 2.6, cx + s * 4.2), z0: D - 1.3, x1: Math.max(cx + s * 2.6, cx + s * 4.2), z1: D, t: 'c' });
    if (cove) R.open.push({ x0: cx - 2.6, z0: D, x1: cx + 2.6, z1: D });
    // (over each way out: the wall, and the corridor's ceiling behind it)
    for (const e of R.ex) { const c = stop(w, e.x - 2.5, DOOR, -12, e.x + 2.5, Math.max(h, DOOR + 0.6) + 1, 0); c.navIgnore = true; }
    R.shut = () => {
      for (const e of R.ex) {
        frame(w, e.x, 0, 2.5, DOOR, 1);
        const dm = [0, 1].map((i) => ({ x: e.x, z: -12 + (i ? 14 : 6) * BD, s: i ? 1 : hsh(e.x, 1, 100) < 0.5 ? 1 : 0 }));
        paint(w, { regs: [{ x0: e.x - 2.5, z0: -12, x1: e.x + 2.5, z1: 0 }], rects: [], open: [{ x0: e.x - 2.5, z0: 0, x1: e.x + 2.5, z1: 0 }], lamps: dm, H: DOOR, ox: e.x - 2.5 * BW, oz: -12, lit: false, marks: 0.7, seed: 5 });
      }
      if (!cove) { const c = mul(lightAt(w, cx, D - 1.6), 0.95); shutter(w.batch, MM(cx, y, D - 0.05, 0, Math.PI, 0), 5.0, DOOR, c); frame(w, cx, D - 0.02, 2.5, DOOR, -1, y); }
      const light = R.ex.map((e) => mul(lightAt(w, e.x, 0.7), 0.95));
      w.deferred.push((grp) => {
        const tmp = new THREE.Group(); for (const f of got) f(tmp);
        R.ex.forEach((e, i) => {
          const pc = e.portcullis; if (!pc) return; while (pc.children.length) pc.remove(pc.children[0]);
          const B = new G.Batch(); shutter(B, MM(0, 0, 0), 5.0, DOOR + 0.02, light[i]); B.build(w.mats, pc, true, null); grp.add(pc);
          if (e.glow) { e.glow.scale.y = DOOR / 6; e.glow.position.y = DOOR / 2; grp.add(e.glow); }
        });
      });
    };
    return R;
  }
  // the walls that close a place of W by D: 3 m of them, the gates left open (and the south's where the way in is)
  function bounds(w, W, D, h, gxs, southOpen) {
    const T = 3, y1 = h + 1, y0 = -1; stop(w, -T, y0, -T, 0, y1, D + T); stop(w, W, y0, -T, W + T, y1, D + T);
    let x = 0; for (const g of gxs) { stop(w, x, y0, -T, g - 2.5, y1, 0); x = g + 2.5; } stop(w, x, y0, -T, W, y1, 0);
    if (southOpen) { stop(w, 0, y0, D, W / 2 - 4.6, y1, D + T); stop(w, W / 2 + 4.6, y0, D, W, y1, D + T); } else stop(w, 0, y0, D, W, y1, D + T);
  }
  const keepLight = (w, L) => { Object.defineProperty(w, '_brL', { value: L, enumerable: false, configurable: true, writable: true }); return L; };

  function genBackroom(area, seed, extraChests, gateN, kind) {
    hooks();
    const rng = new G.RNG(seed), elite = kind === 'elite', h = elite ? BR.H.elite : BR.H.area, layout = F.pickLayout(rng, 'backroom', BR.LAYOUTS), nz = rng.int(15, 17);
    const W = BR.W, D = nz * CELL, gxs = LG.gateXs(W, gateN || 1), deep = !!(G.Run && G.Run.segBase && G.Run.segBase(area) === 'ruin');
    const PL = BR.plan(rng.fork('plan'), { nz, gates: gxs, layout, deep, elite });
    const w = new G.World(W, D, 'backroom'); mats(w);
    w._fmask = new Uint8Array(W * D).fill(1); w._floorDone = {}; w.platTops = []; w._dressed = true;   // (the litter of the other fields' floors is not laid here: props.js P.dress)
    const occ = H.Occ(W, D); FB.reserve(occ, W, D, gateN);
    ground(w, 0, 0, W, D);
    const R = gates(w, rng, W, D, h, { gates: gateN });
    bounds(w, W, D, h, gxs, true); ceiling(w, 0, 0, W, w.arrCove ? D - 0.1 : D + 1, h, true);
    // (some of the masses that stand alone are bare plaster too, as the pillars are)
    for (const r of PL.rects) if (r.t === 'b' && hsh(r.x0, r.z0, 70) < 0.4 && !PL.rects.some((q) => q !== r && q.t === 'b' && q.x0 < r.x1 + 0.05 && q.x1 > r.x0 - 0.05 && q.z0 < r.z1 + 0.05 && q.z1 > r.z0 - 0.05)) r.t = 'c';
    for (const r of PL.rects) { const c = stop(w, r.x0, 0, r.z0, r.x1, h, r.z1); if (r.t === 'c') c.mk = 'brPlain'; }
    for (const r of PL.rects.concat(R.rects)) occ.mark(r.x0 - 0.2, r.z0 - 0.2, r.x1 + 0.2, r.z1 + 0.2, 2);
    const L = keepLight(w, paint(w, { regs: [{ x0: 0, z0: 0, x1: W, z1: D }], rects: PL.rects.concat(R.rects), over: R.over, open: R.open, lamps: PL.lamps, H: h, I: elite ? 0.46 : 0.62, marks: deep ? 1.25 : 0.95, seed: 0 }));
    R.shut();
    left_behind(w, rng, occ, PL, L, W, D, deep);
    flushMarks(w);
    w.brLayout = layout; w.brInfo = { layout, deep, elite, lamps: PL.lamps.length, walls: PL.rects.length };   // (for the tools)
    // ---- what every area has (fieldgen.js finish; not its fire trays over the gates)
    w.fireRects = w.fireRects || [];
    if (G.Fields) G.Fields.place(w, rng, occ, W, D, area);
    if (G.Graves) G.Graves.scatter(w, rng, occ, W, D, 2);
    H.placeChests(w, rng, occ, LG.chestCount(rng, area, kind, extraChests), area);
    w.miniSlots = [-6, -2, 2].map((dx) => ({ x: W / 2 + dx, y: 1.15, z: 12, face: 1 })); w.miniHeal = V(W / 2 + 6, 0, 12);
    w.spawn = { x: W / 2, y: 0, z: D - 4.5, yaw: 0 };
    spawnOnFloor(w);
    return w;
  }
  // foes come in on the floor itself, clear of what stands on it (as in the works: field_plant.js)
  function spawnOnFloor(ww) {
    const R = 0.5, ok = (w, x, y, z) => w.boxFree(x - R, y + 0.05, z - R, x + R, y + 1.9, z + R) && Math.abs(w.floorBelow(x, y + 0.3, z) - y) < 0.06, base = ww.randomOpenCell;
    ww.randomOpenCell = function (rng, filter) { return base.call(this, rng, (x, z, i) => (!filter || filter(x, z, i)) && Math.abs(this.nf[i]) < 0.3 && ok(this, x, this.nf[i], z)); };
    ww.spawnClear = (x, y, z) => ok(ww, x, y, z);
  }

  // ---- what little was left behind: in corners, well apart, against a wall; the way past it kept open
  function left_behind(w, rng, occ, PL, L, W, D, deep) {
    const cor = [];
    for (const f of L.faces) { if (f.t === 'o' || f.b - f.a < 2.4) continue; for (const e of [0, 1]) { if ((e ? f.eb : f.ea) >= 0) continue; const u = e ? f.b : f.a, s = e ? -1 : 1; cor.push(f.ax === 'x' ? { x: f.at, z: u, nx: f.n, nz: 0, tx: 0, tz: s } : { x: u, z: f.at, nx: 0, nz: f.n, tx: s, tz: 0 }); } }
    // (each corner is met twice, along both of its walls)
    rng.shuffle(cor);
    const got = [], want = rng.int(5, 7), kinds = ['boxes', 'boxes', 'cans', 'chairs', 'desk', 'mop', 'flats', 'cans', 'boxes', 'chairs', 'cans'], res = PL.res;
    for (const c of cor) {
      if (got.length >= want) break;
      const at = (u, v) => [c.x + c.tx * u + c.nx * v, c.z + c.tz * u + c.nz * v], [mx, mz] = at(1.2, 0.8);
      if (got.some((q) => Math.hypot(q.x - mx, q.z - mz) < 15) || res.some((r) => mx > r[0] - 2 && mx < r[2] + 2 && mz > r[1] - 2 && mz < r[3] + 2)) continue;
      // (clear for 2.4 m along the wall, 1.2 m out of it, and a way of 2 m past that)
      let ok = true; for (let u = 0.1; u < 2.5 && ok; u += 0.2) for (let v = 0.1; v < 3.4; v += 0.2) { const [x, z] = at(u, v); if (L.solid(x, z)) { ok = false; break; } } if (!ok) continue;
      const k = kinds[got.length % kinds.length], ry = Math.atan2(c.nx, c.nz); got.push({ x: mx, z: mz, k });
      const [ax, az] = at(0, 0), [bx, bz] = at(2.4, 1.2); occ.mark(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), 2);
      CLUSTER[k](w, rng, at, ry, deep);
    }
    w.brLeft = got.length;
  }
  const box4 = (w, x, z, hx, hz, h, surf) => { const c = w.addCollider(x - hx, 0, z - hz, x + hx, h, z + hz, { surf }); c.vis = true; c.noFire = true; return c; };
  // (hx, hz: half its size along and out of a wall; the box laid as the wall runs)
  const along = (ry, a, b) => (Math.abs(Math.sin(ry)) > 0.5 ? [b, a] : [a, b]);
  const CLUSTER = {
    boxes(w, rng, at) { const s = rng.range(0.82, 1.02), [x, z] = at(s / 2 + 0.08, s / 2 + 0.08); G.Props.crate(w, x, z, 0, null, s); if (rng.chance(0.65)) { const t = rng.range(0.7, 0.88), [a, b] = at(s + 0.16 + t / 2, t / 2 + 0.06); G.Props.crate(w, a, b, 0, null, t); } if (rng.chance(0.35)) { const t = rng.range(0.66, 0.8), [a, b] = at(t / 2 + 0.1, s + 0.2 + t / 2); G.Props.crate(w, a, b, 0, null, t); } },
    cans(w, rng, at) { const [x, z] = at(0.5, 0.5); G.Props.barrel(w, x, z, 0, null, true); if (rng.chance(0.7)) { const [a, b] = at(1.34, 0.48); G.Props.barrel(w, a, b, 0, null, rng.chance(0.4)); } },
    chairs(w, rng, at, ry) { const n = rng.int(1, 2); for (let i = 0; i < n; i++) { const [x, z] = at(0.7 + i * 0.95, 0.5 + rng.range(0, 0.35)); brChair(w, x, z, ry + rng.range(-0.5, 0.5), rng.chance(0.3)); } const [x, z] = at(2.2, 0.17), c = lightAt(w, x, z); chair(w.batch, MM(x, 0, z, -0.15, ry, 0), c, { shut: true }); const [hx, hz] = along(ry, 0.23, 0.16); box4(w, x, z, hx, hz, 0.92, 'metal'); },
    desk(w, rng, at, ry) { const [x, z] = at(0.78, 0.42), c = lightAt(w, x, z), m = MM(x, 0, z, 0, ry, 0); desk(w.batch, m, c); const [hx, hz] = along(ry, 0.6, 0.325); box4(w, x, z, hx, hz, 0.73, 'wood'); const [a, b] = at(0.62, 1.12); brChair(w, a, b, ry + Math.PI + rng.range(-0.5, 0.5), false); if (rng.chance(0.5)) { const mm = m.clone().multiply(MM(-0.25, 0.73, 0, 0, 0.3, 0)); carton(w.batch, mm, 0.4, 0.26, 0.3, c, { k: 0.3, open: true }); } },
    mop(w, rng, at, ry) { const [x, z] = at(0.55, 0.45), c = lightAt(w, x, z); mopSet(w.batch, MM(x, 0, z, 0, ry, 0), c); const [hx, hz] = along(ry, 0.3, 0.21); box4(w, x, z, hx, hz, 0.6, 'metal'); const [a, b] = at(1.55, 0.95), r2 = ry + rng.range(-0.4, 0.4); wetBoard(w.batch, MM(a, 0, b, 0, r2, 0), lightAt(w, a, b)); box4(w, a, b, 0.17, 0.17, 0.62, 'wood'); const [e, f] = at(1.7, 1.5); mark(w, 2, [e, 0.005, f], [0.9, 0, 0.2], [-0.2, 0, 0.9], [0, 1, 0], lightAt(w, e, f), false); },
    flats(w, rng, at, ry) { const [x, z] = at(0.85, 0.02), c = lightAt(w, ...at(0.85, 0.5)); flats(w.batch, MM(x, 0, z, 0, ry, 0), c, rng.next()); const [px, pz] = at(0.85, 0.17), [hx, hz] = along(ry, 0.52, 0.17); box4(w, px, pz, hx, hz, 0.8, 'wood'); if (rng.chance(0.6)) { const t = rng.range(0.7, 0.9), [a, b] = at(1.5 + t / 2, t / 2 + 0.08); G.Props.crate(w, a, b, 0, null, t); } },
  };
  F.gen.backroom = (...a) => within(() => genBackroom(...a));

  // ================================================================ the other places of a run through this field
  // lamps in rows about the middle of a place, sx and sz of them apart (counted in boards); each burning as pick(x, z) says
  const rows = (x0, z0, x1, z1, sx, sz, pick) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, out = []; for (let i = -40; i <= 40; i++) for (let j = -40; j <= 40; j++) { const x = cx + i * sx * BW, z = cz + j * sz * BD; if (x < x0 + 1.2 || x > x1 - 1.2 || z < z0 + 1.2 || z > z1 - 1.2) continue; out.push({ x, z, s: pick(x, z) }); } return out; };
  // where the ceiling's grid is counted from so that a lamp over the middle of a place sits in it
  const gridOf = (x0, x1, z0, z1) => ({ ox: (x0 + x1) / 2 - BW / 2 - Math.ceil((x1 - x0) / 2 / BW + 1) * BW, oz: (z0 + z1) / 2 - Math.ceil((z1 - z0) / 2 / BD + 1) * BD });

  // ---- the merchant's hall and the rooms (LG.shop, LG.room: what stands in them is theirs): one wide room of the same make, its ceiling higher
  function roomShell(w0, rng, RW, RD, o) {
    const h = BR.H.room, gxs = LG.gateXs(RW, o.gates || 1); mats(w0); w0._dressed = true;
    ground(w0, 0, 0, RW, RD); const R = gates(w0, rng, RW, RD, h, { gates: o.gates });
    bounds(w0, RW, RD, h, gxs, true); ceiling(w0, 0, 0, RW, RD + 1, h, true);
    // (shallow piers along the side walls, where the room's things leave them the place)
    const piers = []; for (let z = 7; z < RD - 4; z += 7.5) for (const s of [0, 1]) { const r = { x0: s ? RW - 0.35 : 0, z0: z - 0.7, x1: s ? RW : 0.35, z1: z + 0.7, t: 'p' }; if (!o.keep || (o.keep || []).some(([a, b, c, d]) => r.x1 + 0.6 > a && r.x0 - 0.6 < c && r.z1 + 0.6 > b && r.z0 - 0.6 < d)) continue; piers.push(r); stop(w0, r.x0, 0, r.z0, r.x1, h, r.z1); }
    const S = Object.assign({ regs: [{ x0: 0, z0: 0, x1: RW, z1: RD }], rects: R.rects.concat(piers), over: R.over, open: R.open, H: h, I: 0.55, marks: 0.7, seed: 3 }, gridOf(0, RW, 0, RD));
    let bad = 0; S.lamps = rows(0, 0, RW, RD, 5, 14, (x, z) => { const k = hsh(x, z, 110); if (k < 0.14 && Math.hypot(x - RW / 2, z - RD / 2) > 7) return 0; if (k > 0.93 && bad < 2) { bad++; return 2; } return 1; });
    keepLight(w0, paint(w0, S)); R.shut(); flushMarks(w0);
  }

  // ---- the way to the guardian: a long corridor, screens of wall reaching into it from either side by turns (the middle always open), the
  // shop's bay half way down; a pair of steel doors slides aside into the wall at its end; the guardian's hall, as wide as every field's
  // and 14 m high under the same boards and lamps, papered to the top, eight square pillars up to the ceiling
  const GATE = 3.2, RHW = 5.5;
  F.SHELL.backroom = Object.assign({}, F.SHELL.hall, {
    outdoor: false, shafts: false, perim: () => ({}),
    ring(w0, rng, RW, AD) { w0._brH = { rects: [], AD, RW }; ceiling(w0, 0, 0, RW, AD, BR.H.hall, true); },
    road(w0, rng, RW, AD, RD) {
      const cx = RW / 2, gz0 = AD, gz1 = AD + 3, h = BR.H.road, HC = BR.H.hall + 1, nz = gz1 + (RD - gz1) * 0.5, B = w0._brH;
      ground(w0, 0, gz1, RW, RD);
      stop(w0, 0, 0, gz1, cx - RHW, HC, nz - 5); stop(w0, 0, 0, nz + 5, cx - RHW, HC, RD); stop(w0, 0, 0, nz - 5, cx - RHW - 6, HC, nz + 5); stop(w0, cx + RHW, 0, gz1, RW, HC, RD);
      ceiling(w0, cx - RHW - 7, gz1, cx + RHW + 1, w0.arrCove ? RD - 0.1 : RD + 1, h, false); w0.ceilingRoad = h; attic(w0, 0, gz0, RW, RD + 1, HC);
      // the wall between them and its doors
      const dh = 3.6; stop(w0, 0, 0, gz0, cx - GATE, HC, gz1); stop(w0, cx + GATE, 0, gz0, RW, HC, gz1); const over = stop(w0, cx - GATE, dh, gz0, cx + GATE, HC, gz1); over.navIgnore = true;
      const col = w0.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, dh, gz1 - 0.6, { surf: 'metal' }); col.vis = true; col.noFire = true;
      const door = { x: cx, gate: GATE, dh, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => door.mesh;
      w0.slideDoor = door; w0.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: door };
      // the screens
      B.road = []; for (let z = RD - 15, s = 1; z > gz1 + 9; z -= 9.5, s = -s) { if (Math.abs(z - nz) < 8.2) continue; const L = 3.2 + rng.range(0, 0.8), t = rng.chance(0.3) ? 0.6 : THIN, r = s > 0 ? { x0: cx + RHW - L, x1: cx + RHW, z0: z - t, z1: z + t, t: 'w' } : { x0: cx - RHW, x1: cx - RHW + L, z0: z - t, z1: z + t, t: 'w' }; B.road.push(r); stop(w0, r.x0, 0, r.z0, r.x1, h, r.z1); }
      B.seed = rng.int(0, 999); B.nz = nz; B.RD = RD;
      const bx = cx - RHW - 6 + 0.95; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bx, nz + dz]), heal: [bx, nz + 3.6] };
    },
    dress(w0, rng, RW, AD) {
      const B = w0._brH, cx = RW / 2, gz0 = AD, gz1 = AD + 3, h = BR.H.hall, R = B.gates, dh = 3.6; delete w0._brH;
      // the hall. Its lamps burn in patches: bright over the middle, dark toward two of the corners. (fill: from so many lamps some light
      // gets to every wall, however far off; a wall's paper is made out from the middle)
      const S = Object.assign({ regs: [{ x0: 0, z0: 0, x1: RW, z1: AD }], rects: R.rects.filter((r) => r.z0 < AD).concat(B.rects), over: R.over.concat([{ x0: cx - GATE, z0: AD, x1: cx + GATE, z1: AD, y: dh }]), H: h, I: 0.135, fill: 0.32, marks: 0.9, seed: 7 }, gridOf(0, RW, 0, AD));
      let bad = 0; S.lamps = rows(0, 0, RW, AD, 6, 14, (x, z) => { const d = Math.hypot(x - cx, z - AD / 2 + 2) / 40, k = hsh(x, z, 120), p = 0.16 + 0.5 * d * d + 0.55 * Math.max(0, drift(x * 0.12 + B.seed, z * 0.12, 121) - 0.5); if (k < p) return 0; if (k > 0.93 && bad < 6) { bad++; return 2; } return 1; });
      // (the end wall behind the guardian is the best lit place there is: from the doors it stands black against it)
      for (const l of S.lamps) if (l.z < 10 && Math.abs(l.x - cx) < 15) { l.s = 1; l.g = 3.4; }
      const L = keepLight(w0, paint(w0, S));
      // the way there: its own light, its own low ceiling
      const S2 = Object.assign({ regs: [{ x0: cx - RHW, z0: gz1, x1: cx + RHW, z1: B.RD }, { x0: cx - RHW - 6, z0: B.nz - 5, x1: cx - RHW, z1: B.nz + 5 }], rects: R.rects.filter((r) => r.z0 > AD).map((r) => Object.assign({}, r, { x0: Math.max(cx - RHW, r.x0), x1: Math.min(cx + RHW, r.x1) })).concat(B.road), over: [{ x0: cx - GATE, z0: gz1, x1: cx + GATE, z1: gz1, y: dh }], open: R.open, H: BR.H.road, I: 0.88, marks: 1.1, seed: 11 }, { ox: cx - BW / 2 - 9 * BW, oz: gz1 });
      S2.lamps = []; const nj = Math.floor((B.RD - gz1) / BD); let run = 0; for (let j = 6, i = 0; j < nj - 2; j += 12, i++) { const z = gz1 + j * BD, k = hsh(z, B.seed, 122), near = z > B.RD - 7 || z < gz1 + 6 || Math.abs(z - B.nz) < 5; let s = near ? 1 : k < 0.36 && run < 2 ? 0 : k > 0.86 ? 2 : 1; run = s === 0 ? run + 1 : 0; if (S2.rects.some((r) => cx + 0.7 > r.x0 && cx - 0.7 < r.x1 && z + 0.7 > r.z0 && z - 0.7 < r.z1)) s = 0; S2.lamps.push({ x: cx, z, s }); }
      S2.lamps.push({ x: cx - 7 * BW, z: gz1 + Math.round((B.nz - gz1) / BD) * BD, s: 1 });
      const L2 = paint(w0, S2); keepLight(w0, L2);
      // the doorway through the wall between: paper on its sides, a strip of ceiling, the steel frame
      { const S3 = { regs: [{ x0: cx - GATE, z0: gz0, x1: cx + GATE, z1: gz1 }], rects: [], open: [{ x0: cx - GATE, z0: gz0, x1: cx + GATE, z1: gz0 }, { x0: cx - GATE, z0: gz1, x1: cx + GATE, z1: gz1 }], lamps: [{ x: cx, z: gz0 + 1.5, s: 1, g: 0.5, ghost: true }], H: dh, marks: 0, ox: cx - BW / 2 - 3 * BW, oz: gz0 }; paint(w0, S3); }
      frame(w0, cx, gz1, GATE, dh, 1);
      const D3 = w0.slideDoor, c = mul(lightAt(w0, cx, gz1 + 1), 0.95); keepLight(w0, L); frame(w0, cx, gz0, GATE, dh, -1);
      // (asked for a place's light, each side of the doors answers for its own)
      { const of = (z) => (z > (gz0 + gz1) / 2 ? L2 : L); keepLight(w0, { H: h, at: (x, z) => of(z).at(x, z), back: (x, z) => of(z).back(x, z), on: (x, y, z, nx, nz) => of(z).on(x, y, z, nx, nz) }); }
      w0.deferred.push((grp) => { const g = new THREE.Group(), Bt = new G.Batch(); doors(Bt, MM(0, 0, 0), GATE, dh, c); for (const m of Bt.build(w0.mats, g, true, null)) m.receiveShadow = true; g.position.set(cx, 0, D3.z); grp.add(g); D3.mesh = g; });
      R.shut(); flushMarks(w0); w0.ceilingY = h;
    },
    text: { sub: '— 廊下の奥へ —', icon: '🚪', obj: '廊下の奥へ進め' },
  });
  // (a pair of steel leaves, seen from both sides: panels, push plates, kick plates, the gap between them)
  function doors(B, m, hw, h, c) {
    const st = tint([0.74, 0.70, 0.56], c), dk = mul(st, 0.32), pl = tint([0.46, 0.44, 0.38], c); bxm(B, m, 'brSteel', -hw, 0, -0.5, hw, h, 0.5, { uv: 2, tint: st, g: 0.6 });
    for (const s of [-1, 1]) { const f = (a, b, d, e, z, col, mk) => bxm(B, m, mk || 'brPlas', a, b, Math.min(s * 0.5, s * z), d, e, Math.max(s * 0.5, s * z), { tint: col, g: 0, uv: 2 }); f(-0.008, 0, 0.008, h, 0.502, dk); for (const q of [-1, 1]) { const x = q * hw / 2; for (const [a, b, d, e] of [[x - 1.15, 1.35, x + 1.15, 1.37], [x - 1.15, 3.2, x + 1.15, 3.22], [x - 1.15, 1.35, x - 1.13, 3.22], [x + 1.13, 1.35, x + 1.15, 3.22]]) f(a, b, d, e, 0.508, mul(st, 0.8)); f(x - 1.3, 0.05, x + 1.3, 0.34, 0.506, pl, 'brSteel'); f(q * 0.14 - 0.06, 0.95, q * 0.14 + 0.06, 1.35, 0.508, pl); tube(B, m, 'brPlas', [q * 0.3, 0.9, s * 0.56], [q * 0.3, 1.5, s * 0.56], 0.018, pl); for (const y of [0.95, 1.45]) tube(B, m, 'brPlas', [q * 0.3, y, s * 0.5], [q * 0.3, y, s * 0.56], 0.012, pl); } }
  }
  H.ARENA.backroom = function (w0, rng, RW, AD, cx) {
    // (square pillars, 2 m, in two rows of four: cover all the way up, and wide lanes between)
    const s = 1.0; for (const z of [15, 29, 43, 57]) for (const q of [-1, 1]) { const x = cx + q * 14, r = { x0: x - s, z0: z - s, x1: x + s, z1: z + s, t: 'p' }; w0._brH.rects.push(r); stop(w0, r.x0, 0, r.z0, r.x1, BR.H.hall, r.z1); w0.bossPillars.push(V(x, 0, z)); }
    // (two masses of wall in opposite corners)
    for (const r of [{ x0: 0, z0: AD - 6, x1: 7, z1: AD, t: 'b' }, { x0: RW - 6, z0: 0, x1: RW, z1: 8, t: 'b' }]) { w0._brH.rects.push(r); stop(w0, r.x0, 0, r.z0, r.x1, BR.H.hall, r.z1); }
  };
  // (LG.boss in this field: the shared floor, walls, gates and dressing put aside for the time it is built)
  function bossHall(f0, self, args) {
    const fl = H.floors, pe = H.perimeter, ad = H.arenaDressing, st = LG.bossStyle;
    H.floors = (w0, W0, D0) => { mats(w0); w0._dressed = true; w0._fmask.fill(1); ground(w0, 0, 0, W0, D0); };
    H.perimeter = function (w0, rng, W0, D0, o) {
      H.perimeter = pe; let R; try { R = gates(w0, rng, W0, D0, BR.H.hall, { gates: o.gates, noExits: o.noExits, arenaD: undefined }); } finally { H.perimeter = this_; }
      bounds(w0, W0, D0, BR.H.hall, w0.exits.map((e) => e.x), true); w0._brG = R;
    };
    const this_ = H.perimeter; H.arenaDressing = noop; LG.bossStyle = function () { const s = st.apply(this, arguments); return Object.assign({}, s, { arena: 'backroom' }); };
    const SH = F.SHELL.backroom, ring = SH.ring; SH.ring = function (w0) { ring.apply(this, arguments); w0._brH.gates = w0._brG; delete w0._brG; };
    try { return f0.apply(self, args); } finally { H.floors = fl; H.perimeter = pe; H.arenaDressing = ad; LG.bossStyle = st; SH.ring = ring; }
  }

  // ---- the lift that brought a run here (arrival.js): a small hall off the first room and the lift's car standing open at its back, a hand
  // higher than the floor. Its boxes, its veil, its rules are the lift chamber's; the walls either side of the car are filled in
  function liftHall(w0, R) {
    const cx = R.cx, fy = R.fy, D = R.zF, zi = R.zi, zB = R.zB, pz0 = zB - 3.7, hx = R.hx, hh = BR.H.area, cw = 1.95, ch = 2.62, tag = { tag: 'arrival' }, y0 = fy + 0.03;
    for (const c of R.cols) { c.vis = true; c.surf = c.y1 <= fy + 0.04 ? 'cloth' : c.y1 <= fy + 0.2 ? 'metal' : 'wood'; }
    const add = (x0, a, z0, x1, b, z1, s) => { const c = stop(w0, x0, a, z0, x1, b, z1, s, tag); R.cols.push(c); return c; };
    add(cx - hx, fy, pz0, cx - cw, fy + hh, zB); add(cx + cw, fy, pz0, cx + hx, fy + hh, zB);
    add(cx - hx, fy + hh, D - 0.1, cx + hx, fy + hh + 0.8, zB, 'stone').navIgnore = true; add(cx - cw, fy + ch, pz0, cx + cw, fy + hh, zB, 'metal').navIgnore = true;
    // the hall
    const L = paint(w0, { regs: [{ x0: cx - 2.6, z0: D, x1: cx + 2.6, z1: zi }, { x0: cx - hx, z0: zi, x1: cx + hx, z1: pz0 }], rects: [], open: [{ x0: cx - 2.6, z0: D, x1: cx + 2.6, z1: D }, { x0: cx - 2.6, z0: zi, x1: cx + 2.6, z1: zi }], over: [{ x0: cx - cw, z0: pz0, x1: cx + cw, z1: pz0, y: ch - 0.03 }], lamps: [{ x: cx, z: D + 2.6, s: 1 }, { x: cx, z: D - 2, s: 1, g: 0.6, ghost: true }, { x: cx, z: pz0 + 0.6, s: 1, g: 0.4, ghost: true }], H: hh - 0.03, I: 0.74, y0, ox: cx - 2 - 2 * BW, oz: zi - BD * 2, marks: 0.6, seed: 13 });
    // (the hall's floor lies a finger over the room's: a strip of steel over the edge)
    { const c0 = mul(lightAt(w0, cx, D - 0.8), 0.9); bxm(w0.batch, MM(0, fy, 0), 'brSteel', cx - 2.6, 0, D - 0.05, cx + 2.6, 0.034, D + 0.07, { uv: 2, tint: tint([0.42, 0.40, 0.34], c0), g: 0 }); }
    const B = w0.batch, q = L.at(cx, pz0 - 0.6), c = floorC(q.f * 0.9 + 0.35, q.b), m = MM(cx, fy, 0), st = tint([0.62, 0.60, 0.53], c), dk = tint([0.10, 0.09, 0.08], c), G0 = (x0, a, z0, x1, b, z1, mk, col, o) => bxm(B, m, mk, x0, a, z0, x1, b, z1, Object.assign({ uv: 2, tint: col, g: 0 }, o));
    // the car: steel panels with dark joints, a rail, a lamp in its ceiling, the floor of ribbed plate with a worn yellow edge
    const wall = (p, n, k) => quad(B._grp('brSteel'), p.map((v) => [cx + v[0], fy + v[1], v[2]]), n, [[0, 0], [1.8, 0], [1.8, 1.2], [0, 1.2]], [mul(st, k * 0.62), mul(st, k * 0.62), mul(st, k), mul(st, k)]);
    wall([[-cw, 0.16, pz0], [-cw, 0.16, zB], [-cw, ch, zB], [-cw, ch, pz0]], [1, 0, 0], 0.95); wall([[cw, 0.16, zB], [cw, 0.16, pz0], [cw, ch, pz0], [cw, ch, zB]], [-1, 0, 0], 0.95); wall([[-cw, 0.16, zB], [cw, 0.16, zB], [cw, ch, zB], [-cw, ch, zB]], [0, 0, -1], 1.05);
    quad(B._grp('brSteel'), [[cx - cw, fy + ch, pz0], [cx + cw, fy + ch, pz0], [cx + cw, fy + ch, zB], [cx - cw, fy + ch, zB]], [0, -1, 0], [[0, 0], [2, 0], [2, 2], [0, 2]], mul(st, 0.7));
    for (const s of [-1, 1]) { for (let z = pz0 + 0.925; z < zB - 0.3; z += 0.925) G0(Math.min(s * cw, s * (cw - 0.003)), 0.16, z - 0.006, Math.max(s * cw, s * (cw - 0.003)), ch, z + 0.006, 'brPlas', dk); tube(B, m, 'brPlas', [s * (cw - 0.06), 1.05, pz0 + 0.5], [s * (cw - 0.06), 1.05, zB - 0.06], 0.019, mul(st, 1.15)); G0(Math.min(s * cw, s * (cw - 0.012)), 0.16, pz0 + 0.02, Math.max(s * cw, s * (cw - 0.012)), 0.30, zB, 'brSteel', mul(st, 0.6)); }
    for (const x of [-0.975, 0, 0.975]) G0(x - 0.006, 0.16, zB - 0.003, x + 0.006, ch, zB, 'brPlas', dk); tube(B, m, 'brPlas', [-cw + 0.06, 1.05, zB - 0.06], [cw - 0.06, 1.05, zB - 0.06], 0.019, mul(st, 1.15)); G0(-cw, 0.16, zB - 0.012, cw, 0.30, zB, 'brSteel', mul(st, 0.6));
    G0(-1.9, 0.02, pz0 - 0.01, 1.9, 0.161, zB - 0.1, 'brSteel', tint([0.36, 0.34, 0.29], c), { skip: 'b' }); for (let z = pz0 + 0.12; z < zB - 0.2; z += 0.12) G0(-1.88, 0.161, z, 1.88, 0.165, z + 0.03, 'brSteel', tint([0.47, 0.45, 0.39], c), { skip: 'bew' }); G0(-1.9, 0.1611, pz0 - 0.01, 1.9, 0.167, pz0 + 0.07, 'brPlas', tint([0.62, 0.42, 0.06], c)); G0(-cw, 0.02, pz0, -1.9, 0.16, zB, 'brPlas', dk); G0(1.9, 0.02, pz0, cw, 0.16, zB, 'brPlas', dk);
    // (its panel of buttons, one lit; the frame round the car's mouth, the leaves of its doors drawn back into it; the call button and the floor's sign outside)
    { const x = cw - 0.02, z = pz0 + 0.24; G0(x, 0.95, z - 0.11, x + 0.02, 1.75, z + 0.11, 'brPlas', mul(st, 1.1)); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const on = i === 0 && s < 0; tube(B, m, on ? 'brLamp' : 'brPlas', [x + 0.002, 1.06 + i * 0.085, z + s * 0.045], [x - 0.012, 1.06 + i * 0.085, z + s * 0.045], 0.021, on ? [2.4, 0.9, 0.12] : tint([0.8, 0.77, 0.66], c), 12); } G0(x - 0.004, 1.62, z - 0.07, x, 1.7, z + 0.07, 'brDark', [1, 1, 1]); G0(x - 0.006, 1.635, z - 0.012, x - 0.004, 1.685, z + 0.012, 'brLamp', [2.2, 0.5, 0.06]); }
    for (const s of [-1, 1]) { G0(Math.min(s * cw, s * (cw + 0.13)), 0, pz0 - 0.03, Math.max(s * cw, s * (cw + 0.13)), ch + 0.1, pz0 + 0.02, 'brSteel', mul(st, 1.1), { g: 0.5 }); G0(Math.min(s * cw, s * (cw - 0.05)), 0.16, pz0 + 0.05, Math.max(s * cw, s * (cw - 0.05)), ch, pz0 + 0.1, 'brSteel', mul(st, 0.85)); } G0(-cw, ch - 0.03, pz0 - 0.03, cw, ch + 0.1, pz0 + 0.02, 'brSteel', mul(st, 1.1));
    G0(cw + 0.42, 1.0, pz0 - 0.014, cw + 0.52, 1.24, pz0, 'brPlas', mul(st, 1.15)); tube(B, m, 'brPlas', [cw + 0.47, 1.12, pz0 - 0.012], [cw + 0.47, 1.12, pz0 - 0.026], 0.022, tint([0.85, 0.82, 0.7], c), 12); G0(-0.28, ch + 0.24, pz0 - 0.03, 0.28, ch + 0.5, pz0, 'brPlas', dk); G0(-0.02, ch + 0.29, pz0 - 0.032, 0.02, ch + 0.45, pz0 - 0.03, 'brLamp', [2.2, 0.5, 0.06]);
    { const z = (pz0 + zB) / 2, y = fy + ch - 0.004, r = 0.6; quad(B._grp('brLamp'), [[cx - r, y, z - r], [cx + r, y, z - r], [cx + r, y, z + r], [cx - r, y, z + r]], [0, -1, 0], FACE_UV, mul(TUNE.on, 0.9)); for (const [a, b, d, e] of [[-r - 0.04, -r - 0.04, r + 0.04, -r], [-r - 0.04, r, r + 0.04, r + 0.04], [-r - 0.04, -r, -r, r], [r, -r, r + 0.04, r]]) G0(a, ch - 0.02, z + b, d, ch, z + e, 'brSteel', mul(st, 1.1)); w0.addLight(cx, fy + 2.1, z, { flame: 0, emit: false, steady: true, intensity: 0.7, range: 5, color: '#ffeec4', prio: 1 }); w0.hum.push({ x: cx, y: fy + ch, z, k: 1, v: 1 }); }
    flushMarks(w0);
  }

  // ---------------------------------------------------------------- into the shared code (put in once, when the first place of this field is made: what is wrapped
  // is loaded after this file)
  let hooked = false;
  // the anomaly that takes the light (depth.js, 暗黒): the lamps go out with it and their hum stops; the failing ones alone still stutter
  function lampsOut(on) {
    const M = G.Tex.materials('backroom'), w = G.world; if (!M.brLamp) return; on = on && !!w && w.biome === 'backroom';
    M.vc.brLamp.color.setScalar(on ? 0.008 : 1); for (const m of [M.brDark, M.vc.brDark]) m.emissiveIntensity = on ? 0 : 1;
    if (!w || w.biome !== 'backroom' || !!w._brHum === on) return;
    if (on) { w._brHum = w.hum; w.hum = (w.hum || []).filter((h) => h.k === 2); } else { w.hum = w._brHum; w._brHum = null; }
    for (const l of w.lightSources) if (l.brs === 1) { if (on) { l.brI = l.intensity; l.intensity = 0; } else if (l.brI !== undefined) l.intensity = l.brI; }
  }
  function hooks() {
    if (hooked) return; hooked = true; hookBreak(); hookGraves();
    const GM = G.game; if (GM && GM.setDarkness && !GM.setDarkness._br) { const d0 = GM.setDarkness; GM.setDarkness = function (on) { const r = d0.apply(this, arguments); lampsOut(!!on); return r; }; GM.setDarkness._br = true; }
    const A = G.Arrival; if (A && A.build && !A.build._br) { const b0 = A.build; A.build = function (w0, ...r) { if (!w0 || w0.biome !== 'backroom') return b0.call(this, w0, ...r); let out = null; const got = silent(w0, () => { out = within(() => b0.call(this, w0, ...r)); }); for (const f of got) w0.deferred.push(f); if (out) liftHall(w0, out); return out; }; A.build._br = true; }
    // (under a low ceiling the gates' signs hang from it, small, over the shutter: areas.js)
    const S = G.Areas; if (S && S.signPlace && !S.signPlace._br) { const s0 = S.signPlace; S.signPlace = function (w0) { if (w0 && w0.biome === 'backroom' && w0.ceilingY < 6.4) { const k = w0.ceilingY < 4.5 ? 0.42 : 0.7; return { y: w0.ceilingY - 2.4 * k / 2 - 0.08, k, z: 1.9, low: true }; } return s0.apply(this, arguments); }; S.signPlace._br = true; }
  }
  for (const k of ['shop', 'room', 'boss']) { const f0 = LG[k]; if (!f0) continue; LG[k] = function (area, ...r) { if (!(G.Tex && G.Tex.biomeFor && G.Tex.biomeFor(area) === 'backroom') || r[1] === 'casino' || [].concat(r[1])[0] === 'sovereign') return f0.call(this, area, ...r);   // (the casino is a hall of its own, and so is the last king's: fieldgen.js finalArena)
     hooks(); return within(() => (k === 'boss' ? bossHall(f0, this, [area, ...r]) : f0.call(this, area, ...r))); }; }
  { const base = LG.shellFor; LG.shellFor = (w0) => (w0 && w0.biome === 'backroom' ? roomShell : base ? base(w0) : null); }
  // for what is built in this field elsewhere (the duel's cover, js/coop/cover.js), the same way and in the same light
  BR.T = { MM, quad, bxm, tube, carton, flats, lightAt, lightOn };
  F._backroom = { mats, paint, thing, carton, cartons, chair, desk, can, bin, mopSet, wetBoard, flats, shutter, within, TUNE };
})();
