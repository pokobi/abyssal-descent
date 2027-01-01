'use strict';
// The library (js/field_library.js), checked without a browser (some minutes). For every seed and kind of area:
//   - it was built as asked at the first throw; the same seed gives the same place; every gate, chest and gallery can be walked to from the
//     way in and back, with the moving cases wherever they are (the whole round is run through), and the foes' grid as it is mended while
//     they move is the grid that would be built afresh;
//   - nobody is pressed into anything: a player, and foes of three widths, stood all over a moving case's way for a whole round are never in
//     a wall, never thrown, and one standing on top goes with it;
//   - a player walking and jumping in eight directions from places all over the area ends in nothing, under nothing and outside nothing;
//   - nothing stands before a gate; its sign is in sight.
//   node tests/library_check.js [-n 30] [-v]     (exit code 0 = all fine)
const { spawnSync } = require('child_process');
const argv = process.argv.slice(2), at = argv.indexOf('-n'), N = at >= 0 ? +argv[at + 1] : 30, VB = argv.includes('-v');
const JOBS = []; for (let i = 0; i < N; i++) JOBS.push([i, ['combat', 'combat', 'elite', 'defense', 'feast'][i % 5], [6, 8, 10, 12, 14][i % 5], (Math.imul(i + 1, 2654435761) ^ 0x51f15e) >>> 0, i % 4 === 3 ? 1 : i % 4 === 2 ? 2 : 3]);
if (argv[0] !== '--part') {
  const fails = [], seen = {}; let ms = [], tot = {};
  for (let i = 0; i < JOBS.length; i += 5) {
    const r = spawnSync(process.execPath, ['--max-old-space-size=1800', __filename, '--part', JSON.stringify(JOBS.slice(i, i + 5))], { encoding: 'utf8', maxBuffer: 16 << 20, timeout: 600000 });
    const m = /^PART (.*)$/m.exec(r.stdout || ''); if (!m) { fails.push(`areas ${i}..: the process ended with ${r.status}: ${String(r.stderr || r.stdout).slice(-600)}`); continue; }
    const o = JSON.parse(m[1]); fails.push(...o.fails); ms = ms.concat(o.ms); for (const k of o.lay) seen[k] = (seen[k] || 0) + 1; for (const k in o.tot) tot[k] = k.startsWith('max') ? Math.max(tot[k] || 0, o.tot[k]) : (tot[k] || 0) + o.tot[k];
    if (VB) for (const l of o.log) console.log(l);
  }
  console.log(`${JOBS.length} areas ${JSON.stringify(seen)}; built in ${(ms.reduce((a, b) => a + b, 0) / Math.max(1, ms.length)).toFixed(0)} ms (most ${Math.max(0, ...ms).toFixed(0)}); ${JSON.stringify(tot)}`);
  if (N >= 12) for (const k of ['stacks', 'nave', 'rotunda']) if (!seen[k]) fails.push(`no area laid out as ${k}`);
  console.log(fails.length ? fails.slice(0, 60).map((f) => 'FAIL ' + f).join('\n') + `\nLIBRARY CHECK FAILED (${fails.length})` : 'LIBRARY CHECK PASSED'); process.exit(fails.length ? 1 : 0);
}
const S = require('./headless/game.js'), { G } = S, P = G.player, LB = G.Library, F = G.FieldGen;
const fails = [], ms = [], lay = [], log = [], tot = { stands: 0, walks: 0, foes: 0, maxStep: 0, maxOut: 0 };
const dyn = (w, x0, y0, z0, x1, y1, z1, not) => w.query(x0, y0, z0, x1, y1, z1).filter((c) => c !== not && c.alive !== false && !c.ghost && !c.temp && c.x1 > x0 && c.x0 < x1 && c.y1 > y0 && c.y0 < y1 && c.z1 > z0 && c.z0 < z1);
// the grid's own ways: from each cell to its neighbours no higher than a step, on both layers
function flood(w, sx, sz) {
  const n = w.nf.length, seen = new Uint8Array(n), q = [], s = w.navIdx(sx, sz, 0.1); if (s >= 0) { seen[s] = 1; q.push(s); }
  const lay = n / w.N | 0; for (let h = 0; h < q.length; h++) { const i = q[h], c = i % w.N, x = c % w.Wn, z = (c / w.Wn) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= w.Wn || Z * w.Wn >= w.N) continue; for (let l = 0; l < lay; l++) { const j = l * w.N + Z * w.Wn + X; if (seen[j] || w.nb[j]) continue; if (Math.abs(w.nf[j] - w.nf[i]) > 0.62) continue; seen[j] = 1; q.push(j); } } }
  return seen;
}
const at3 = (w, seen, x, z, y) => { for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = w.navIdx(x + dx, z + dz, y + 0.1); if (i >= 0 && seen[i] && Math.abs(w.nf[i] - y) < 0.7) return true; } return false; };
const sig = (w) => { let h = 2166136261; for (const c of w.colliders) for (const v of [c.x0, c.y0, c.z0, c.x1, c.y1, c.z1]) { h ^= Math.round(v * 1000); h = Math.imul(h, 16777619); } return (h >>> 0) + ':' + w.colliders.length; };
for (const [n, kind, area, seed, gates] of JSON.parse(argv[1])) {
  const name = `${n} ${kind} ${area} ${seed} g${gates}`, bad = (s) => fails.push(name + ' ' + s);
  const t0 = performance.now(), w = S.gen('library', area, seed, { gates, kind }); ms.push(performance.now() - t0); lay.push(w.layout);
  const s0 = sig(w); const w2 = S.gen('library', area, seed, { gates, kind }); if (sig(w2) !== s0) bad('the same seed gave another place');
  G.world = w; S.enter(w); if (!w.nf && w.buildNav) w.buildNav();
  const ms0 = w.movers, sets = ms0.map((m) => m.t); log.push(`${name} ${w.layout} D${w.D} cases ${ms0.length} chests ${w.interactables.filter((i) => i.type === 'chest').length} colliders ${w.colliders.length}`);
  if (ms0.length < 3) bad('only ' + ms0.length + ' moving cases');
  // ---- the ways, all through a round
  const R0 = w.randomOpenCell; void R0;
  const upY = LB.UP, chests = w.interactables.filter((i) => i.type === 'chest').map((c) => [c.pos.x, c.pos.y - 0.5, c.pos.z]);
  for (let k = 0; k <= 26; k++) {
    if (k) for (let f = 0; f < 60; f++) F.tickMovers(w, 1 / 60 * 1.13); if (k) for (let f = 0; f < 20; f++) F.tickMovers(w, 0);
    if (k % 2) continue;
    if (k) { const nb = w.nb.slice(), nf = w.nf.slice(); w.buildNav(); let d = 0, wh = ''; for (let i = 0; i < nb.length; i++) if (nb[i] !== w.nb[i] || (!nb[i] && Math.abs(nf[i] - w.nf[i]) > 0.05)) { d++; if (!wh) wh = `${i % w.N % w.Wn - (w.xo || 0)},${((i % w.N) / w.Wn | 0) - (w.zo || 0)} L${i / w.N | 0} ${nb[i]}/${w.nb[i]} ${nf[i].toFixed(1)}/${w.nf[i].toFixed(1)}`; } if (d) bad(`at ${k}: the mended grid is not the fresh one in ${d} cells (${wh})`); }
    const seen = flood(w, w.spawn.x, w.spawn.z);
    for (const e of w.exits) if (!at3(w, seen, e.x, 3.5, 0)) bad(`at ${k}: the gate at ${e.x} is cut off`);
    for (const c of chests) if (!at3(w, seen, c[0], c[2], c[1]) && !at3(w, seen, c[0] + 1, c[2] + 1, c[1]) && !at3(w, seen, c[0] - 1, c[2] - 1, c[1])) bad(`at ${k}: the chest at ${c.map((v) => v.toFixed(1))} is cut off`);
    for (const x of [2, w.W - 2]) if (!at3(w, seen, x, w.D / 2, upY)) bad(`at ${k}: the gallery at ${x} is cut off`);
    for (const m of ms0) for (const q of [-1.6, 1.6]) for (const x of [m.x0 + 0.5, m.x1 + m.dx - 0.5]) if (!at3(w, seen, x, (m.z0 + m.z1) / 2 + q, 0)) bad(`at ${k}: beside a moving case ${x.toFixed(1)},${(m.z0 + q).toFixed(1)} is cut off`);
    if (k === 0 || k === 14) { let o = 0, r = 0; for (let i = 0; i < w.N; i++) if (!w.nb[i] && Math.abs(w.nf[i]) < 0.1) { o++; if (seen[i]) r++; } if (r < o * 0.97) bad(`at ${k}: ${o - r} of ${o} m2 of floor cut off`); }
  }
  // ---- stood in a moving case's way
  const rng = new G.RNG(seed ^ 77);
  const inIt = (p, r, h) => dyn(w, p.x - r + 0.03, p.y + 0.56, p.z - r + 0.03, p.x + r - 0.03, p.y + h - 0.03, p.z + r - 0.03);
  for (const m of ms0) {
    const zc = (m.z0 + m.z1) / 2, X = []; for (let x = m.x0 - 0.7; x < m.x1 + m.dx + 0.8; x += 0.7) for (const z of [0, 0.45, -0.45, 0.8, -0.8]) X.push([x, zc + z]);
    const pick = (r, h) => X.filter(([x, z]) => !inIt({ x, y: 0, z }, r, h).length);
    for (const start of [0.21, 0.71]) {
      // foes: bare bodies, all at once (they do not push one another here)
      const back = m.t; m.t = m.period * (start - 0.005); LB.set(m, LB.at(m)); const keep = w.movers; w.movers = [m];
      const E = []; for (const [r, h] of [[0.45, 1.8], [0.8, 2.6], [1.3, 3.4]]) for (const [x, z] of pick(r, h)) E.push({ alive: true, def: {}, pos: { x, y: 0, z }, radius: r / 0.9, height: h, r });
      const L = G.enemies.list; G.enemies.list = E; const pl = G.player; G.player = null; const pr = E.map((e) => [e.pos.x, e.pos.z]);
      for (let f = 0; f < m.period * 0.3 * 60 + 20; f++) { F.tickMovers(w, 1 / 60); E.forEach((e, i) => { const d = Math.hypot(e.pos.x - pr[i][0], e.pos.z - pr[i][1]); tot.maxStep = Math.max(tot.maxStep, d); if (d > 0.25 && !e.t) { e.t = 1; bad(`a foe ${e.r} wide thrown ${d.toFixed(2)} m at ${e.pos.x.toFixed(1)},${e.pos.z.toFixed(1)} (case ${m.x0.toFixed(1)},${zc})`); } pr[i] = [e.pos.x, e.pos.z]; const q = inIt(e.pos, e.r, e.height); e.n = q.length ? (e.n || 0) + 1 : 0; if (!e.b && (e.n > 14 || q.some((c) => c !== m.col))) { e.b = 1; const c = inIt(e.pos, e.r, e.height)[0]; bad(`a foe ${e.r} wide pressed into ${c === m.col ? 'the case' : `a wall ${c.x0.toFixed(1)}..${c.x1.toFixed(1)} ${c.z0.toFixed(1)}..${c.z1.toFixed(1)}`} at ${e.pos.x.toFixed(2)},${e.pos.z.toFixed(2)} (case ${m.x0.toFixed(1)}..${m.x1.toFixed(1)},${zc} f${f})`); } }); }
      tot.foes += E.length; G.enemies.list = L; G.player = pl;
      // the player, one at a time, as the game moves it
      m.t = m.period * (start - 0.005); LB.set(m, LB.at(m));
      for (const [x, z] of pick(P.hw, P.height).filter((q, i) => (i + n) % 14 === 0)) {
        m.t = m.period * (start - 0.005); LB.set(m, LB.at(m)); S.K.down.clear(); S.put(x, 0, z); let px = P.pos.x, pz = P.pos.z, b = false; tot.stands++;
        for (let f = 0; f < m.period * 0.3 * 60 + 20; f++) { F.tickMovers(w, 1 / 60); S.frame(1 / 60); const d = Math.hypot(P.pos.x - px, P.pos.z - pz); px = P.pos.x; pz = P.pos.z; tot.maxStep = Math.max(tot.maxStep, d); if (S.embed() || d > 0.25 || P.pos.y > 1.2) { b = true; bad(`the player ${S.embed() ? 'pressed into something' : d > 0.25 ? `thrown ${d.toFixed(2)} m` : 'lifted'} at ${px.toFixed(2)},${pz.toFixed(2)} from ${x.toFixed(1)},${z.toFixed(1)} (case ${m.x0.toFixed(1)}..${m.x1.toFixed(1)},${zc} f${f})`); break; } }
        if (b) break;
      }
      // on top: along with it
      m.t = m.period * (start - 0.005); LB.set(m, LB.at(m)); S.put((m.col.x0 + m.col.x1) / 2, m.col.y1, zc); const rel = P.pos.x - m.col.x0; for (let f = 0; f < m.period * 0.3 * 60 + 20; f++) { F.tickMovers(w, 1 / 60); S.frame(1 / 60); } if (Math.abs(P.pos.x - m.col.x0 - rel) > 0.3 || P.pos.y < m.col.y1 - 0.1) bad(`one standing on a case is left behind (${(P.pos.x - m.col.x0 - rel).toFixed(2)}, y ${P.pos.y.toFixed(1)})`);
      m.t = back; LB.set(m, LB.at(m)); w.movers = keep;
    }
  }
  // ---- walked and jumped from everywhere
  const seen = flood(w, w.spawn.x, w.spawn.z), C = []; for (let i = 0; i < w.nf.length; i++) if (seen[i]) C.push(i);
  for (let k = 0; k < 90; k++) {
    const i = C[rng.int(0, C.length - 1)], c = i % w.N, x = c % w.Wn - (w.xo || 0) + 0.5, z = ((c / w.Wn) | 0) - (w.zo || 0) + 0.5, a = (k % 8) * Math.PI / 4;
    S.K.down.clear(); S.put(x, w.nf[i], z); if (S.embed(0.05)) continue; P.yaw = a; S.K.down.add('forward'); S.K.down.add('sprint'); tot.walks++; let st = 0;
    for (let f = 0; f < 200; f++) { if (f % 34 === 20) { S.K.hit.add('jump'); S.K.down.add('jump'); } else if (f % 34 === 26) S.K.down.delete('jump'); F.tickMovers(w, 1 / 60); S.frame(1 / 60); st = S.embed() && !P.mantle ? st + 1 : 0; if (st > 25 || P.pos.y < -0.3 || P.pos.x < -0.1 || P.pos.x > w.W + 0.1 || P.pos.z > w.D + 0.1 || P.pos.z < -13) { bad(`walking from ${x.toFixed(1)},${w.nf[i].toFixed(1)},${z.toFixed(1)} toward ${(a * 57.3).toFixed(0)}: in or through something at ${P.pos.x.toFixed(2)},${P.pos.y.toFixed(2)},${P.pos.z.toFixed(2)}`); break; } if (P.pos.y > 18.9 || (P.pos.y > 14.2 && Math.abs(P.pos.x - w.W / 2) > w.lib.plan.VW + 0.1)) { bad('above the ceiling'); break; } }
    tot.maxOut = Math.max(tot.maxOut, Math.hypot(P.pos.x - x, P.pos.z - z));
  }
  // ---- the middle way: clear from the way in to the gates, wherever the cases are
  { const q = w.query(w.W / 2 - 2.4, 0.7, 10, w.W / 2 + 2.4, 3.4, w.D - 6).filter((c) => c.alive !== false && !c.ghost && !c.temp); if (q.length) bad(`something stands in the middle way (${q[0].x0.toFixed(1)},${q[0].y1.toFixed(1)},${q[0].z0.toFixed(1)})`); for (const m of ms0) if (Math.min(m.x0, m.x1) < w.W / 2 + 4.5 && m.x1 + m.dx > w.W / 2 - 4.5) bad('a moving case comes to the middle way'); }
  // ---- the gates
  for (const e of w.exits) { const q = dyn(w, e.x - 2.4, 0.1, 0.5, e.x + 2.4, 5, 8); if (q.length) bad(`something stands before the gate at ${e.x} (${q[0].x0.toFixed(1)},${q[0].z0.toFixed(1)})`); if (G.Areas && G.Areas.signPlace) { const p = G.Areas.signPlace(w, e); if (p.low || p.k < 1 || p.y < 10) bad(`the sign of the gate at ${e.x} hangs low (${p.y})`); } }
  for (const e of S.errs.keys()) if (/library/.test(e)) bad('error: ' + e.slice(0, 300)); S.errs.clear();
}
console.log('PART ' + JSON.stringify({ fails, ms, lay, tot, log }));
