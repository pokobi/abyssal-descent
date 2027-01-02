'use strict';
// What is seen through is shot through, without a browser. In every field, every layout of it:
//   - open work (a collider's c.bars: rails, fences, grilles, lattices): a shot and a line of sight pass it somewhere between its rails, a body
//     walking at it does not, and a foe on the other side knows it has to go round (world.js railBetween);
//   - what is as solid as it looks (pillars, posts a hand wide and more) stops the shot aimed at its middle;
//   - nothing upright and thin is left that is called a grate (seen through) and yet stops shots, but for what is on the list below.
//   node tests/seethru_check.js [--only field,field] [-n seeds per layout, 1] [-v]     (a field at a time in a process of its own; exit code 0 = all fine)
const { spawnSync } = require('child_process');
const FIELDS = ['grave', 'gate', 'halls', 'hamlet', 'dusk', 'battlefield', 'catacombs', 'castle', 'shaft', 'flooded', 'foundry', 'mine', 'frozen', 'pillars', 'sanctum', 'plant', 'backroom', 'mall', 'fightpit', 'highrise', 'glitch', 'jukai', 'library', 'station', 'snowpeak', 'shroom', 'twister', 'neon'];
const argv = process.argv.slice(2), val = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, N = +val('-n', 1), VERB = argv.includes('-v');
if (argv[0] !== '--part') {
  const only = val('--only', ''), L = only ? only.split(',') : FIELDS, fails = [], sum = { areas: 0, bars: 0, shots: 0, bodies: 0, foes: 0, posts: 0 };
  for (const f of L) {
    const r = spawnSync(process.execPath, ['--max-old-space-size=1800', __filename, '--part', f, '-n', String(N)], { encoding: 'utf8', maxBuffer: 16 << 20, timeout: 600000 }), m = /^PART (.*)$/m.exec(r.stdout || '');
    if (!m) { fails.push(`${f}: ended with ${r.status}: ${String(r.stderr || r.stdout).slice(-400)}`); continue; }
    const o = JSON.parse(m[1]); fails.push(...o.fails); for (const k in sum) sum[k] += o.sum[k];
    console.log(`${f}: ${o.sum.areas} areas, ${o.sum.bars} seen through (${o.sum.shots} shot through, ${o.sum.bodies} walked at, ${o.sum.foes} between a foe and you), ${o.sum.posts} posts${o.fails.length ? '  ' + o.fails.length + ' BAD' : ''}`);
    if (VERB) for (const s of o.notes) console.log('   ' + s);
  }
  console.log(`${sum.areas} areas, ${sum.bars} boxes seen through: ${sum.shots} shot through, ${sum.bodies} walked at, ${sum.foes} between a foe and you; ${sum.posts} posts`);
  console.log(fails.length ? fails.slice(0, 60).map((f) => 'FAIL ' + f).join('\n') + `\nSEETHRU CHECK FAILED (${fails.length})` : 'SEETHRU CHECK PASSED'); process.exit(fails.length ? 1 : 0);
}
const field = argv[1], S = require('./headless/game.js'), { G, THREE } = S, V3 = THREE.Vector3, fails = [], notes = [], sum = { areas: 0, bars: 0, shots: 0, bodies: 0, foes: 0, posts: 0 };
// (called a grate, upright, and as good as shut: what it is)
const SHUT = [];
let lays = [null]; const pl = G.FieldGen.pickLayout; G.FieldGen.pickLayout = function (rng, f, list) { if (f === field) lays = list; return pl.apply(this, arguments); };
const at = (c) => `${((c.x0 + c.x1) / 2).toFixed(1)}, ${c.y0.toFixed(1)}, ${((c.z0 + c.z1) / 2).toFixed(1)} (${(c.x1 - c.x0).toFixed(2)} x ${(c.y1 - c.y0).toFixed(2)} x ${(c.z1 - c.z0).toFixed(2)} ${c.surf}${c.mk ? ' ' + c.mk : ''})`;
function one(lay, seed, n, kind) {
  const name = `${field} ${kind}${lay ? '/' + lay : ''} ${seed}`; let bad = 0; const no = (s) => { if (bad++ < 8) fails.push(name + ': ' + s); };
  if (lay) G.FieldGen.forceLayout[field] = lay; else delete G.FieldGen.forceLayout[field];
  let w; try { w = S.area(n, kind, field, seed); } catch (e) { no('threw ' + String(e.stack).split('\n').slice(0, 3).join(' | ')); return; }
  sum.areas++; const C = w.colliders.filter((c) => c.alive !== false && !c.ghost && !c.enemyOnly && !c.trigger), P = (c, ax, d, y, u) => { u = u === undefined ? 0.5 : u; return ax === 'x' ? new V3(d, y, c.z0 + (c.z1 - c.z0) * u) : new V3(c.x0 + (c.x1 - c.x0) * u, y, d); };
  let b0 = 0, s0 = 0, t0 = 0;
  for (const c of C) {
    const ax = c.x1 - c.x0 <= c.z1 - c.z0 ? 'x' : 'z', lo = c[ax + '0'], hi = c[ax + '1'], H = c.y1 - c.y0, dir = ax === 'x' ? new V3(1, 0, 0) : new V3(0, 0, 1);
    if (c.bars) {
      b0++; let thru = 0, side = 0.5, other = false;
      for (const [k, u] of [[0.5, 0.5], [0.35, 0.5], [0.65, 0.5], [0.2, 0.5], [0.5, 0.12], [0.5, 0.88]]) { const h = w.raycast(P(c, ax, lo - 0.3, c.y0 + H * k, u), dir, hi - lo + 0.6); if (!h) { thru = k; side = u; break; } if (!h.c.shotOnly) other = true; }
      // (a table standing out of a wall: its top is across the short way, and one shoots past it the long way)
      if (!thru && !other && c.navIgnore) { const a2 = ax === 'x' ? 'z' : 'x', p = P(c, a2, c[a2 + '0'] - 0.1, c.y0 + H / 2), h = w.raycast(p, ax === 'x' ? new V3(0, 0, 1) : new V3(1, 0, 0), c[a2 + '1'] - c[a2 + '0'] + 0.2); if (!h) { s0++; continue; } if (!h.c.shotOnly) other = true; }
      if (thru) { s0++; if (!w.los(P(c, ax, lo - 0.3, c.y0 + H * thru, side), P(c, ax, hi + 0.3, c.y0 + H * thru, side)) && !C.some((q) => q.shotOnly && q.x1 > c.x0 && q.x0 < c.x1 && q.z1 > c.z0 && q.z0 < c.z1)) no('shot through, not seen through: ' + at(c)); } else if (!other) no('open work that stops a shot: ' + at(c));
      if (H < 0.7 || hi - lo > 1.2) continue;
      for (const s of [-1, 1]) {
        const p = P(c, ax, s < 0 ? lo - 0.55 : hi + 0.55, c.y0 + 0.5), y = w.floorBelow(p.x, p.y, p.z); if (y < c.y0 - 0.6 || y > c.y1 - 0.6 || !w.boxFree(p.x - 0.35, y + 0.05, p.z - 0.35, p.x + 0.35, y + 1.75, p.z + 0.35)) continue;
        const q = new V3(p.x, y + 0.002, p.z), v = new V3(), far = P(c, ax, s < 0 ? hi + 0.55 : lo - 0.55, y); w.pp = true; for (let f = 0; f < 24; f++) { v.set(0, 0, 0); v[ax] = -s * 5; w.moveBox(q, v, 1 / 60, 0.35, 1.75, { canStep: true, stepH: 0.5 }); } w.pp = false; t0++;
        if (s < 0 ? q[ax] > lo : q[ax] < hi) no('a body walks through ' + at(c));
        if (y + 0.65 > c.y0 && y + 0.65 < c.y1) { sum.foes++; if (!w.railBetween(new V3(p.x, y, p.z), far)) no('a foe would walk straight at ' + at(c)); }
        break;
      }
      continue;
    }
    if (c.shotOnly || c.dest || !c.vis || c.tg) continue;
    const a = c.x1 - c.x0, b = c.z1 - c.z0;
    if (c.tag === 'grate') { if (H > 0.5 && Math.min(a, b) < 0.6 && !SHUT.some((q) => q(c, field))) no('called a grate, and it stops a shot: ' + at(c)); continue; }
    if (a >= 0.2 && b >= 0.2 && a <= 1 && b <= 1 && H >= 2.2) { const h = w.raycast(P(c, ax, lo - 0.02, c.y0 + Math.min(1.2, H / 2)), dir, hi - lo + 0.1); sum.posts++; if (!h) no('a post lets a shot through: ' + at(c)); }
  }
  sum.bars += b0; sum.shots += s0; sum.bodies += t0; notes.push(`${name}: ${C.length} boxes, ${b0} seen through, ${s0} shot through, ${t0} walked at`);
}
one(null, 1001, 3, 'combat'); const L = lays.slice();
for (let i = 0; i < L.length; i++) for (let s = 0; s < N; s++) if (L[i] || s) one(L[i], 1017 + i * 31 + s * 7919, 3 + s, 'combat');
for (const k of ['shop', 'event', 'boss']) one(null, 3001, k === 'boss' ? 7 : 5, k);
console.log('PART ' + JSON.stringify({ fails, notes, sum })); process.exit(0);
