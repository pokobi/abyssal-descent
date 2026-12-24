'use strict';
// The backrooms' plan (js/field_backroom.js BR.plan), checked without a browser (some seconds): the same dice give the same maze; from the way
// in every gate and nearly all of the floor can be walked to, by the game's own metre grid and by a body 1.9 m wide; every cell of the
// lattice has two ways out or more (no passage whose closing cuts the ground in two); no opening under 2 m; there is room for foes;
// the lamps are shared out as they should be, never three dead ones in a row, and no place without a burning lamp near and in sight.
//   node tests/backroom_check.js [-v] [-n 60]     -v: the first few drawn in letters     (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), argv = process.argv.slice(2), V = argv.includes('-v'), NS = argv.includes('-n') ? +argv[argv.indexOf('-n') + 1] : 72;
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : stub()), apply: () => stub(), construct: () => stub() });
const ctx = { THREE: stub(), document: stub(), console, performance: { now: () => 0 }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: { userAgent: '' }, location: { search: '', href: '' }, addEventListener() {}, setTimeout() {}, setInterval() {}, requestAnimationFrame() {} };
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx; vm.createContext(ctx);
for (const f of ['util', 'field_backroom']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: 'js/' + f + '.js' });
const G = ctx.G, BR = G.Backroom, fails = [], bad = (s) => { if (fails.length < 40) fails.push(s); };
// (levelgen.js LG.gateXs)
const gateXs = (W, n) => (n >= 3 ? [Math.round(W * 0.22), Math.round(W / 2), Math.round(W * 0.78)] : n === 2 ? [Math.round(W * 0.3), Math.round(W * 0.7)] : [Math.round(W / 2)]);
const stat = { open: [], reach: [], wide: [], foes: [], dead: { top: [], deep: [] }, flick: { top: [], deep: [] }, lamps: [], rects: [], dark: [], walk: [] };
for (let s = 0; s < NS; s++) {
  const seed = (s * 2654435761 + 12345) >>> 0, o = { nz: [15, 16, 17][s % 3], gates: gateXs(BR.W, s % 5 === 4 ? 1 : 3), layout: BR.LAYOUTS[s % BR.LAYOUTS.length], deep: s % 2 === 1, elite: s % 6 === 5 };
  const name = `seed ${seed} ${o.elite ? 'elite' : o.layout}${o.deep ? ' deep' : ''}`;
  const P = BR.plan(new G.RNG(seed), o), Q = BR.plan(new G.RNG(seed), o);
  if (JSON.stringify([P.rects, P.lamps]) !== JSON.stringify([Q.rects, Q.lamps])) bad(name + ': the same seed gave another maze');
  const { W, D, NX, NZ, rects } = P, inBox = (x0, z0, x1, z1) => rects.some((r) => x1 > r.x0 && x0 < r.x1 && z1 > r.z0 && z0 < r.z1);
  // the game's grid (world.js buildNav): a metre a cell, blocked where a body of 0.64 m stands in something, a floor only where none is
  const nb = new Uint8Array(W * D); let open = 0;
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const b = inBox(x + 0.18, z + 0.18, x + 0.82, z + 0.82); nb[z * W + x] = b ? 1 : 0; if (!b) open++; }
  const go = (nx, nz, blocked, x0, z0) => { const seen = new Uint8Array(nx * nz), q = [z0 * nx + x0]; seen[q[0]] = 1; for (let h = 0; h < q.length; h++) { const c = q[h], x = c % nx; for (const [d, ok] of [[-1, x > 0], [1, x < nx - 1], [-nx, c >= nx], [nx, c + nx < nx * nz]]) if (ok && !seen[c + d] && !blocked[c + d]) { seen[c + d] = 1; q.push(c + d); } } return { seen, n: q.length }; };
  const f = go(W, D, nb, W / 2, D - 5);
  for (const g of o.gates) if (!f.seen[3 * W + g]) bad(`${name}: the gate at ${g} cannot be walked to`);
  if (f.n < open * 0.985) bad(`${name}: ${open - f.n} of ${open} metres of floor cut off`);
  stat.open.push(open); stat.reach.push(f.n / open);
  // a body 1.9 m wide, on a grid of a quarter metre
  { const K = 4, nx = W * K, nz = D * K, R = 0.95, b2 = new Uint8Array(nx * nz); for (const r of rects) for (let z = Math.max(0, Math.ceil((r.z0 - R) * K - 0.5 + 1e-6)); z < Math.min(nz, (r.z1 + R) * K - 0.5 - 1e-6); z++) for (let x = Math.max(0, Math.ceil((r.x0 - R) * K - 0.5 + 1e-6)); x < Math.min(nx, (r.x1 + R) * K - 0.5 - 1e-6); x++) b2[z * nx + x] = 1;
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) if ((x + 0.5) / K < R || (z + 0.5) / K < R || W - (x + 0.5) / K < R || D - (z + 0.5) / K < R) b2[z * nx + x] = 1;
    const g = go(nx, nz, b2, W / 2 * K, (D - 5) * K); let cells = 0, got = 0; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { if (P.blk[j * NX + i]) continue; cells++; const mid = BR.OFF + BR.CELL / 2, x = Math.floor((BR.CELL * i + mid) * K), z = Math.floor(Math.min(D - 1.2, BR.CELL * j + mid) * K); if (g.seen[z * nx + Math.min(nx - 5, x)]) got++; }
    if (got < cells) bad(`${name}: ${cells - got} of ${cells} cells closed to a body 1.9 m wide`); stat.wide.push(got / cells); }
  // two ways to everywhere
  const br = P.bridges(); if (br.length) bad(`${name}: ${br.length} passages with no way round them (${br.slice(0, 3).map((b) => b.map((c) => (c % NX) + ',' + ((c / NX) | 0)).join('-')).join(' ')})`);
  let ends = 0; for (let c = 0; c < NX * NZ; c++) if (!P.blk[c] && P.pass(c).length < 2) ends++; if (ends) bad(`${name}: ${ends} dead ends`);
  // kept bare
  for (const r of P.res) if (inBox(r[0] + 0.21, r[1] + 0.21, r[2] - 0.21, r[3] - 0.21)) bad(`${name}: something stands on ground kept bare (${r.map((v) => v.toFixed(0))})`);
  // where a foe can come in: floor walked to, 14 m and more from the way in, nothing within a metre
  let foes = 0; for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) if (f.seen[z * W + x] && Math.hypot(x - W / 2, z - D + 4.5) > 14 && !nb[z * W + x - 1] && !nb[z * W + x + 1] && !nb[(z - 1) * W + x] && !nb[(z + 1) * W + x]) foes++;
  if (foes < 900) bad(`${name}: room for foes on ${foes} metres only`); stat.foes.push(foes);
  // the lamps
  const L = P.lamps, n = L.length, key = o.deep ? 'deep' : 'top', dead = L.filter((l) => !l.s).length, fl = L.filter((l) => l.s === 2).length;
  stat.lamps.push(n); stat.rects.push(rects.length); stat.dead[key].push(dead / n); stat.flick[key].push(fl / n);
  if (Math.abs(fl / n - BR.SHARE[key][1]) > 0.04) bad(`${name}: ${(fl / n * 100).toFixed(0)}% of the lamps failing`);
  if (dead / n > BR.SHARE[key][2] + 0.03 || dead / n < BR.SHARE[key][2] - (o.deep ? 0.13 : 0.05)) bad(`${name}: ${(dead / n * 100).toFixed(0)}% of the lamps dead`);
  const at = new Map(L.map((l) => [l.i * 100 + l.j, l]));
  for (const l of L) for (const [a, b] of [[1, 0], [0, 1]]) { const nx = (q) => q && (at.get((q.i + a) * 100 + q.j + b) || at.get((q.i + 2 * a) * 100 + q.j + 2 * b)), p = nx(l), q = nx(p); if (l.s === 0 && p && p.s === 0 && q && q.s === 0) bad(`${name}: three dead lamps in a row from ${l.i},${l.j}`); }
  for (const l of L) if (inBox(l.x - 0.67, l.z - 0.67, l.x + 0.67, l.z + 0.67)) bad(`${name}: a lamp in a wall at ${l.x},${l.z}`);
  // the floor's light, metre by metre: what of the lamps' light falls there, 1 right under one lamp that burns (field_backroom.js light)
  let min = 9, dark = 0, cnt = 0; for (let z = 1; z < D; z += 2) for (let x = 1; x < W; x += 2) { if (!f.seen[z * W + x]) continue; cnt++; let e = 0, near = 99; for (const l of L) { if (!l.s) continue; const d2 = (l.x - x - 0.5) ** 2 + (l.z - z - 0.5) ** 2; if (d2 > 400) continue; if (rects.some((r) => BR.cross(x + 0.5, z + 0.5, l.x, l.z, r.x0, r.z0, r.x1, r.z1))) continue; near = Math.min(near, Math.sqrt(d2)); e += (l.s === 2 ? 0.6 : 1) * (43.56 / (43.56 + d2)) ** 2; } if (near > 18) dark++; min = Math.min(min, e); }
  stat.dark.push(dark / cnt); if (dark > cnt * 0.04) bad(`${name}: ${dark} of ${cnt} places with no burning lamp within 18 m in sight`);
  if (V && s < 6) { console.log(`\n${name}  ${W} x ${D}, ${rects.length} boxes, ${n} lamps (${dead} dead, ${fl} failing)   # wall  O pillar  * burning  ~ failing  o dead`); for (let z = 0; z < D; z++) { let q = ''; for (let x = 0; x < W; x++) { const l = L.find((l) => Math.floor(l.x) === x && Math.floor(l.z) === z), r = rects.find((r) => x + 0.5 > r.x0 && x + 0.5 < r.x1 && z + 0.5 > r.z0 && z + 0.5 < r.z1); q += l ? '*o~'[l.s === 1 ? 0 : l.s === 0 ? 1 : 2] : r ? (r.t === 'c' ? 'O' : r.t === 'b' ? '%' : '#') : ' '; } console.log(q + '|'); } }
}
const mm = (a, k) => (a.length ? `${(Math.min(...a) * k).toFixed(k === 1 ? 0 : 1)} .. ${(a.reduce((p, q) => p + q, 0) / a.length * k).toFixed(k === 1 ? 0 : 1)} .. ${(Math.max(...a) * k).toFixed(k === 1 ? 0 : 1)}` : '-');
console.log(`${NS} mazes (least .. mean .. most): floor ${mm(stat.open, 1)} m2, walked to ${mm(stat.reach, 100)}%, by 1.9 m ${mm(stat.wide, 100)}%, for foes ${mm(stat.foes, 1)} m2, boxes ${mm(stat.rects, 1)}, lamps ${mm(stat.lamps, 1)}`);
for (const k of ['top', 'deep']) console.log(`  ${k}: dead ${mm(stat.dead[k], 100)}%, failing ${mm(stat.flick[k], 100)}%`);
console.log(`  no burning lamp within 18 m in sight: ${mm(stat.dark, 100)}% of the floor`);
if (fails.length) { console.log(fails.map((f) => '  NG ' + f).join('\n')); console.log(`BACKROOM CHECK FAILED (${fails.length})`); process.exit(1); }
console.log('BACKROOM CHECK OK');
