'use strict';
// The fighting pit (js/field_fightpit.js), checked without a browser (some minutes). For every seed and kind of area:
//   - it was built as asked; the same seed gives the same place; every gate, chest and floor above can be walked to from the way in and back;
//   - the blades: on their groove all through a round, never where a wall, a post or a drum stands, never near the way in or a gate; what they cut
//     is what is drawn of them (a body beside one, over one, before one); a red lamp is lit before one comes by; a foe and the player are cut
//     once a passing, and thrown clear of everything;
//   - a player walking and jumping in eight directions from places all over the area ends in nothing, under nothing and outside nothing;
//   - nothing stands before a gate; its sign is in sight.
//   node tests/fightpit_check.js [-n 30] [-v]     (exit code 0 = all fine)
const { spawnSync } = require('child_process');
const argv = process.argv.slice(2), at = argv.indexOf('-n'), N = at >= 0 ? +argv[at + 1] : 30, VB = argv.includes('-v');
const JOBS = []; for (let i = 0; i < N; i++) JOBS.push([i, ['combat', 'combat', 'elite', 'defense', 'feast'][i % 5], [6, 8, 10, 12, 14][i % 5], (Math.imul(i + 1, 2654435761) ^ 0x2b41d7) >>> 0, i % 4 === 3 ? 1 : i % 4 === 2 ? 2 : 3]);
if (argv[0] !== '--part') {
  const fails = [], seen = {}; let ms = [], tot = {};
  for (let i = 0; i < JOBS.length; i += 5) {
    const r = spawnSync(process.execPath, ['--max-old-space-size=1800', __filename, '--part', JSON.stringify(JOBS.slice(i, i + 5))], { encoding: 'utf8', maxBuffer: 16 << 20, timeout: 600000 });
    const m = /^PART (.*)$/m.exec(r.stdout || ''); if (!m) { fails.push(`areas ${i}..: the process ended with ${r.status}: ${String(r.stderr || r.stdout).slice(-600)}`); continue; }
    const o = JSON.parse(m[1]); fails.push(...o.fails); ms = ms.concat(o.ms); for (const k of o.lay) seen[k] = (seen[k] || 0) + 1; for (const k in o.tot) tot[k] = k.startsWith('min') ? Math.min(tot[k] ?? 1e9, o.tot[k]) : k.startsWith('max') ? Math.max(tot[k] || 0, o.tot[k]) : (tot[k] || 0) + o.tot[k];
    if (VB) for (const l of o.log) console.log(l);
  }
  console.log(`${JOBS.length} areas ${JSON.stringify(seen)}; built in ${(ms.reduce((a, b) => a + b, 0) / Math.max(1, ms.length)).toFixed(0)} ms (most ${Math.max(0, ...ms).toFixed(0)}); ${JSON.stringify(tot)}`);
  if (N >= 12) for (const k of ['pit', 'twin', 'stage']) if (!seen[k]) fails.push(`no area laid out as ${k}`);
  console.log(fails.length ? fails.slice(0, 60).map((f) => 'FAIL ' + f).join('\n') + `\nFIGHTPIT CHECK FAILED (${fails.length})` : 'FIGHTPIT CHECK PASSED'); process.exit(fails.length ? 1 : 0);
}
const S = require('./headless/game.js'), { G } = S, P = G.player, FP = G.Fightpit, F = G.FieldGen;
const fails = [], ms = [], lay = [], log = [], tot = { walks: 0, cuts: 0, maxOut: 0 };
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
  const t0 = performance.now(), w = S.gen('fightpit', area, seed, { gates, kind }); ms.push(performance.now() - t0); lay.push(w.layout);
  const s0 = sig(w); const w2 = S.gen('fightpit', area, seed, { gates, kind }); if (sig(w2) !== s0) bad('the same seed gave another place');
  G.world = w; w.finalize(); S.enter(w); if (!w.nf && w.buildNav) w.buildNav();
  const m = w.fp.m, chests = w.interactables.filter((i) => i.type === 'chest').map((c) => [c.pos.x, c.pos.y - 0.5, c.pos.z]); log.push(`${name} ${w.layout} D${w.D} blades ${w.fp.discs.length} chests ${chests.length} colliders ${w.colliders.length}`);
  // ---- the ways
  const seen = flood(w, w.spawn.x, w.spawn.z), rng = new G.RNG(seed ^ 77);
  for (const e of w.exits) if (!at3(w, seen, e.x, 3.5, 0)) bad(`the gate at ${e.x} is cut off`);
  for (const c of chests) if (!at3(w, seen, c[0], c[2], c[1]) && !at3(w, seen, c[0] + 1, c[2] + 1, c[1]) && !at3(w, seen, c[0] - 1, c[2] - 1, c[1])) bad(`the chest at ${c.map((v) => v.toFixed(1))} is cut off`);
  for (const q of w.platTops) if (!at3(w, seen, q.cx, q.cz, q.y)) bad(`the floor above at ${q.cx.toFixed(1)},${q.cz.toFixed(1)} is cut off`);
  { let o = 0, r = 0, up = 0, wh = ''; for (let i = 0; i < w.nf.length; i++) if (!w.nb[i] && Math.abs(w.nf[i]) < 0.1) { o++; if (seen[i]) r++; else if (!wh) { const c = i % w.N; wh = `${c % w.Wn - (w.xo || 0)},${((c / w.Wn) | 0) - (w.zo || 0)}`; } } else if (!w.nb[i] && seen[i] && Math.abs(w.nf[i] - FP.UP) < 0.1) up++; if (r < o * 0.985) bad(`${o - r} of ${o} m2 of floor cut off (${wh})`); if (up < 250) bad(`only ${up} m2 up above`); tot.maxShut = Math.max(tot.maxShut || 0, o - r); tot.minUp = Math.min(tot.minUp || 1e9, up); }
  // ---- the blades, a round of theirs
  if (w.fp.discs.length < 3) bad('only ' + w.fp.discs.length + ' blades');
  const gaps = w.fp.paths.map((p) => p.L / p.n / FP.BLADE.V); for (const g of gaps) if (g < 3 || g > 7) bad(`a blade every ${g.toFixed(1)} s`);
  const sh = new Set(); for (let t = 0; t < m.period; t += 0.06) for (const q of w.fp.discs) { const a = FP.at(q.p, q.i, t), R = FP.BLADE.R; for (const e of [-1, -0.5, 0, 0.5, 1]) { const x = a[0] + a[2] * e * R * 0.95, z = a[1] + a[3] * e * R * 0.95, c = dyn(w, x - 0.07, 0.1, z - 0.07, x + 0.07, 1.4, z + 0.07)[0]; if (c) { const k = `${c.x0.toFixed(1)},${c.z0.toFixed(1)}`; if (!sh.has(k)) { sh.add(k); bad(`a blade runs into something at ${k}`); } } } if (Math.hypot(a[0] - w.spawn.x, a[1] - w.spawn.z) < 8) sh.add('way in') && bad('a blade by the way in'); for (const e of w.exits) if (Math.hypot(a[0] - e.x, a[1]) < 10) { if (!sh.has('g' + e.x)) { sh.add('g' + e.x); bad('a blade by the gate at ' + e.x); } } }
  // (where it cuts: a body of the player's round and height)
  { F.tickMovers(w, 0.001); const q = w.fp.discs[0], r = 0.3, at = (a, s, y) => ({ x: q.x + q.tx * a - q.tz * s, y, z: q.z + q.tz * a + q.tx * s }); for (const [a, s, y, want] of [[0, 0, 0, 1], [0, 0.34, 0, 1], [0, 0.45, 0, 0], [1.15, 0, 0, 1], [1.7, 0, 0, 0], [0, 0, 1.4, 1], [0, 0, 1.56, 0], [1.1, 0, 1.3, 0]]) if (!!FP.in(q, at(a, s, y), r, 1.8) !== !!want) bad(`a body at ${a},${s},${y} of a blade: ${want ? 'not cut' : 'cut'}`); }
  // (the lamps: each red before a blade is at it)
  { const on = new Map(); for (let t = 0; t < m.period * 1.2; t += 0.1) { F.tickMovers(w, 0.1); w.fp.lamps.forEach((l, i) => { if (l.on) on.set(i, (on.get(i) || 0) + 0.1); else on.set(i, 0); for (const q of w.fp.discs) if (q.p === l.p && Math.hypot(q.x - l.x, q.z - l.z) < 1.1 && t > 2 && on.get(i) < 1.0 && !l.bad) { l.bad = 1; bad(`a lamp at ${l.x.toFixed(1)},${l.z.toFixed(1)} lit too late`); } }); } }
  // (the player stood on the groove, here and there: cut once, thrown into nothing)
  { let hits = 0; const h0 = G.Gim.hurtMe; G.Gim.hurtMe = (f) => { hits++; if (Math.abs(f - FP.BLADE.ME) > 1e-9) bad('a cut of ' + f); return 1; }; for (const q of w.fp.discs) for (let j = 0; j < 4; j++) { const a = FP.at(q.p, q.i, m.t + 0.5 + j * 0.01), y = w.fp.now || 0; void y; S.K.down.clear(); S.put(a[0] + rng.range(-0.2, 0.2), 0, a[1] + rng.range(-0.2, 0.2)); hits = 0; for (let f = 0; f < 66; f++) { F.tickMovers(w, 1 / 60); S.frame(1 / 60); if (S.embed()) { bad('thrown into something by a blade at ' + P.pos.x.toFixed(1) + ',' + P.pos.z.toFixed(1)); break; } } if (hits !== 1) bad(`a player on the groove was cut ${hits} times by one passing`); tot.cuts += hits; for (let f = 0; f < 80; f++) { S.put(w.spawn.x, 0, w.spawn.z); F.tickMovers(w, 1 / 60); } } G.Gim.hurtMe = h0; }
  // ---- walked and jumped from everywhere
  const C = []; for (let i = 0; i < w.nf.length; i++) if (seen[i]) C.push(i);
  for (let k = 0; k < 110; k++) {
    const i = C[rng.int(0, C.length - 1)], c = i % w.N, x = c % w.Wn - (w.xo || 0) + 0.5, z = ((c / w.Wn) | 0) - (w.zo || 0) + 0.5, a = (k % 8) * Math.PI / 4;
    S.K.down.clear(); S.put(x, w.nf[i], z); if (S.embed(0.05)) continue; P.yaw = a; S.K.down.add('forward'); S.K.down.add('sprint'); tot.walks++; let st = 0;
    for (let f = 0; f < 200; f++) { if (f % 34 === 20) { S.K.hit.add('jump'); S.K.down.add('jump'); } else if (f % 34 === 26) S.K.down.delete('jump'); S.frame(1 / 60); st = S.embed() && !P.mantle ? st + 1 : 0; if (st > 25 || P.pos.y < -0.3 || P.pos.x < -0.1 || P.pos.x > w.W + 0.1 || P.pos.z > w.D + 0.1 || P.pos.z < -13) { bad(`walking from ${x.toFixed(1)},${w.nf[i].toFixed(1)},${z.toFixed(1)} toward ${(a * 57.3).toFixed(0)}: in or through something at ${P.pos.x.toFixed(2)},${P.pos.y.toFixed(2)},${P.pos.z.toFixed(2)}`); break; } const r = 12, dx = Math.max(0, r - P.pos.x, P.pos.x - (w.W - r)), dz = Math.max(0, r - P.pos.z, P.pos.z - (w.D - r)); if (dx > 0 && dz > 0 && Math.hypot(dx, dz) > r + 0.3) { bad(`in among the seats at ${P.pos.x.toFixed(1)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(1)}`); break; } }
    tot.maxOut = Math.max(tot.maxOut, Math.hypot(P.pos.x - x, P.pos.z - z));
  }
  // ---- the gates
  for (const e of w.exits) { const q = dyn(w, e.x - 2.4, 0.1, 0.5, e.x + 2.4, 5, 8); if (q.length) bad(`something stands before the gate at ${e.x} (${q[0].x0.toFixed(1)},${q[0].z0.toFixed(1)})`); if (G.Areas && G.Areas.signPlace) { const p = G.Areas.signPlace(w, e); if (p.low || p.k < 1 || p.y < 10) bad(`the sign of the gate at ${e.x} hangs low (${p.y})`); } }
  for (const e of S.errs.keys()) if (/fightpit/.test(e)) bad('error: ' + e.slice(0, 300)); S.errs.clear();
}
console.log('PART ' + JSON.stringify({ fails, ms, lay, tot, log }));
