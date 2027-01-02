'use strict';
// Every field as it is laid out, with all that is stood in it once you are there (shrine, headstones, beacons, the hunt's strong foes),
// checked without a browser (about a minute): the seeds that were found wanting, and a few more of each field. In every one
//   - every gate can be walked to, and no chest stands in something;
//   - where a foe may be brought in it can walk out of, and nothing stands there (the grid knows of what was stood in it since, world.js navPatch);
//   - a foundry has a crucible, a hunt a strong foe, a defence its three beacons;
//   - with the veil of the shrine's trial up, each place its foes come out at can be walked to from the middle of the square;
// then, on a battlefield: a strong foe that blinks to your side comes out clear of what stands there (bosses.js BS.beside), and a slab of
// 石壁 set down on somebody by a wall leaves nobody in it (abilities.js).
//   node tests/fieldgen_check.js [-n 2] [field,field]     -n: how many more of each field     (exit code 0 = all fine)
const { spawnSync } = require('child_process');
const FIELDS = ['grave', 'gate', 'halls', 'sanctum', 'battlefield', 'plant', 'shaft', 'mine', 'pillars', 'catacombs', 'castle', 'backroom', 'mall', 'hamlet', 'dusk', 'flooded', 'foundry', 'frozen', 'twister', 'jukai', 'station', 'glitch', 'neon', 'highrise'];
FIELDS.push('fightpit', 'snowpeak', 'shroom');
FIELDS.push('library');
const KNOWN = [ // (each fell short of one of these before: 2026-12-26)
  ['combat', 'halls', 10, 623017234], ['elite', 'plant', 12, 242698642], ['combat', 'shaft', 10, 1353790670], ['elite', 'hamlet', 3, 1973822454],
  ['combat', 'flooded', 8, 1358493883], ['feast', 'flooded', 19, 1358420157], ['combat', 'foundry', 2, 1541759135], ['combat', 'foundry', 8, 1541868075], ['elite', 'mine', 19, 1113142804],
  ['defense', 'catacombs', 5, 3757164358], ['defense', 'catacombs', 11, 3757346906],
];
const argv = process.argv.slice(2), at = argv.indexOf('-n'), MORE = at >= 0 ? +argv[at + 1] : 1, ONLY = (argv.find((a, i) => !a.startsWith('-') && (at < 0 || i !== at + 1)) || '').split(',').filter(Boolean);
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

if (argv[0] !== '--part') {
  const L = KNOWN.slice();
  FIELDS.forEach((f, j) => { for (let i = 0; i < MORE; i++) L.push([['combat', 'elite', 'defense', 'feast'][(i + j) % 4], f, [2, 5, 8, 10, 12, 15, 17, 19][(i * 3 + j) % 8], (hash(f) ^ Math.imul(i + 1, 7919)) >>> 0]); });
  const A = L.filter((q) => !ONLY.length || ONLY.includes(q[1])), fails = []; let n = 0, shrines = 0;
  // (a new process every ten areas: a page's worth of things stays held)
  for (let i = 0; i <= A.length; i += 10) {
    const part = i + 10 > A.length ? A.slice(i).concat([['moves', 'battlefield', 12, 2765808209]]) : A.slice(i, i + 10);
    const r = spawnSync(process.execPath, ['--max-old-space-size=1800', __filename, '--part', JSON.stringify(part)], { encoding: 'utf8', maxBuffer: 16 << 20, timeout: 240000 });
    const m = /^PART (.*)$/m.exec(r.stdout || ''); if (!m) { fails.push(`areas ${i} to ${i + part.length - 1}: the process ended with ${r.status}: ${String(r.stderr || r.stdout).slice(-400)}`); continue; }
    const o = JSON.parse(m[1]); n += o.n; shrines += o.shrines; fails.push(...o.fails); if (o.note) console.log(o.note);
  }
  console.log(`${n} areas, ${shrines} trials`);
  console.log(fails.length ? fails.map((f) => 'FAIL ' + f).join('\n') + `\nFIELDGEN CHECK FAILED (${fails.length})` : 'FIELDGEN CHECK PASSED'); process.exit(fails.length ? 1 : 0);
}

const S = require('./headless/game.js'), { G, THREE } = S, V3 = THREE.Vector3, P = G.player, GM = G.game, SH = G.Shrine;
const fails = [], D8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
let shrines = 0, note = '';
const xyz = (w, i) => { const c = i % w.N; return [c % w.Wn - w.xo + 0.5, w.nf[i], ((c / w.Wn) | 0) - w.zo + 0.5]; };
// the ways of a walker, with what stands between two cells reckoned in (world.js nfe)
function walk(w, s) {
  if (!w.nfe) w.navEdges(0, 0, w.Wn - 1, w.Dn - 1);
  const seen = new Uint8Array(w.nf.length), q = [s]; seen[s] = 1;
  while (q.length) {
    const a = q.pop(), c = a % w.N, x = c % w.Wn, z = (c / w.Wn) | 0;
    for (const d of [1, 3, 4, 6]) { const X = x + D8[d][0], Z = z + D8[d][1]; if (X < 0 || Z < 0 || X >= w.Wn || Z >= w.Dn || (w.nfe[a] >> d & 1)) continue; const b = w.land(a, Z * w.Wn + X); if (b >= 0 && !seen[b] && w.canStep(a, b)) { seen[b] = 1; q.push(b); } }
  }
  return seen;
}
function area(kind, f, n, seed) {
  const name = `${kind} ${f} ${n} ${seed}`, bad = (s) => fails.push(name + ': ' + s);
  let w; try { w = S.area(n, kind, f, seed, { shrine: kind === 'combat' || kind === 'elite' }); S.enter(w); } catch (e) { bad('threw ' + String(e.stack).split('\n').slice(0, 3).join(' | ')); return; }
  if (w.field !== f) bad('laid out as ' + w.field);
  const A = w.arrival && w.arrival.out, R = w.reachMask, RE = walk(w, A ? w.navIdx(A.x, A.z, w.arrival.fy) : w.navIdx(w.spawn.x, w.spawn.z, w.spawn.y));
  for (const ex of w.exits || []) { const i = w.navIdx(ex.x, 3.5); if (i < 0 || !RE[i]) bad(`the gate at ${ex.x} cannot be walked to`); }
  for (const it of w.interactables) if (it.type === 'chest') { const y = it.pos.y - 0.5, own = it.own || [], q = w.query(it.pos.x - 0.5, y + 0.12, it.pos.z - 0.5, it.pos.x + 0.5, y + 0.6, it.pos.z + 0.5).filter((c) => !own.includes(c)); if (q.length) bad(`the chest at ${it.pos.x.toFixed(1)} ${y.toFixed(1)} ${it.pos.z.toFixed(1)} stands in something (${q[0].surf}, ${(q[0].y1 - y).toFixed(1)} m high)`); }
  // (a beacon: no foe is brought in near one, arena2.js)
  const B = kind === 'defense' ? G.Arena2.cur().beacons : [], shut = [], inn = [];
  for (let i = 0; i < R.length; i++) {
    if (!R[i] || w.nb[i] || w.npen[i] > 0.4 || !w.leadsOut(i)) continue; const [x, y, z] = xyz(w, i); if (B.some((b) => Math.hypot(b.x - x, b.z - z) < 2)) continue;
    if (!RE[i]) shut.push([x, y, z]); if (w.query(x - 0.01, y + 0.05, z - 0.01, x + 0.01, y + 1.8, z + 0.01).some((c) => !c.navIgnore && !c.dest && c.y1 > y + 0.75)) inn.push([x, y, z]);
  }
  const say = (L) => `${L.length} (${L[0].map((v) => v.toFixed(1)).join(' ')})`;
  if (shut.length > 2) bad('foes may be brought in where they cannot walk out: ' + say(shut)); if (inn.length) bad('foes may be brought in inside of something: ' + say(inn));
  if (f === 'foundry' && !(w.gims || []).some((g) => g.kind === 'crucible')) bad('no crucible');
  if (kind === 'elite' && !G.Hunt.plan.list.length) bad('a hunt with no strong foe');
  if (kind === 'defense' && B.length < 3) bad(B.length + ' beacons');
  if (SH.st && SH.st.w === w && SH.st.fence) trial(w, SH.st, seed, bad);
}
// a body's own way over the square, a quarter of a metre at a time, from the middle (a stair and the floor under it both); then where the trial's foes come out
function trial(w, st, seed, bad) {
  shrines++; const { C, FH } = st.spot, Q = 0.25, M = Math.ceil(FH / Q), key = (a, b, y) => ((a + 500) * 1000 + b + 500) * 16 + Math.max(0, Math.min(15, Math.floor(y / 2.4) + 4)), seen = new Map([[key(0, 0, C.y), C.y]]), q = [[0, 0, C.y]], cut = [], inn = [];
  st.rng = new G.RNG(seed ^ 77); P.pos.set(C.x, C.y, C.z); SH._walls(st, true);
  while (q.length) { const [a, b, y] = q.pop(); for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a2 = a + da, b2 = b + db, x = C.x + a2 * Q, z = C.z + b2 * Q; if (Math.abs(a2) > M || Math.abs(b2) > M || Math.abs(x - C.x) > FH - 0.2 || Math.abs(z - C.z) > FH - 0.2) continue; const g = w.groundAt(new V3(x, y + 0.55, z), 0.3, 3.2); if (!(g > y - 2.6) || g > y + 0.56 || seen.has(key(a2, b2, g)) || !w.bodyFree(new V3(x, g + 0.03, z), 0.3, 1.7)) continue; seen.set(key(a2, b2, g), g); q.push([a2, b2, g]); } }
  for (let r = 0; r < 4; r++) for (const p of SH._points(st, 5)) {
    const a = Math.round((p.x - C.x) / Q), b = Math.round((p.z - C.z) / Q); let ok = false;
    for (let da = -2; da <= 2 && !ok; da++) for (let db = -2; db <= 2; db++) { for (const h of [-2.4, 0, 2.4]) { const y = seen.get(key(a + da, b + db, p.y + h)); if (y !== undefined && Math.abs(y - p.y) < 1.1) ok = true; } if (ok) break; }
    if (!ok) cut.push(p); if (w.query(p.x - 0.15, p.y + 0.6, p.z - 0.15, p.x + 0.15, p.y + 1.5, p.z + 0.15).some((c) => !c.navIgnore && !c.enemyOnly && !c.dest)) inn.push(p);
  }
  SH._walls(st, false);
  for (const [L, s] of [[cut, 'cut off from the middle'], [inn, 'in something']]) if (L.length) bad(`${L.length} of the trial's foes come out ${s} (${L[0].toArray().map((v) => v.toFixed(1)).join(' ')})`);
}
function moves(f, n, seed) {
  const w = S.area(n, 'elite', f, seed), A = G.abilities; S.enter(w); let sd = 9; const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  const by = []; for (let k = 0; k < w.N; k++) if (w.reachMask[k] && !w.nb[k] && Math.abs(w.nf[k]) < 0.3) { const x = k % w.Wn, z = (k / w.Wn) | 0; if (x > 1 && z > 1 && x < w.Wn - 2 && z < w.Dn - 2 && [1, -1, w.Wn, -w.Wn].some((d) => w.nb[k + d])) by.push(xyz(w, k)); }
  const spot = () => { const [x, y, z] = by[Math.floor(rnd() * by.length)]; return [x + rnd() - 0.5, y, z + rnd() - 0.5]; };
  // beside you, with banks and walls all round
  if (!G.bosses.beside) fails.push('bosses.js: no BS.beside'); else {
    const e = G.Hunt.plan.list[0], b = { world: w, hu: { g: e.s.g, d: e.s.d }, pos: new V3(e.s.x, 0, e.s.z) }; let n = 0, inn = 0;
    for (let i = 0; i < 400; i++) { const [x, , z] = spot(); P.pos.set(x, 0, z); const p = G.bosses.beside(b, 3.4, 3.4); n++; if (w.query(p.x - 0.3, 0.9, p.z - 0.3, p.x + 0.3, 1.5, p.z + 0.3).length || !G.Hunt.inside(b, p.x, p.z)) inn++; }
    if (inn) fails.push(`a strong foe that blinks to your side came out in something ${inn} times of ${n}`); note += `${n} blinks; `;
  }
  // a slab of 石壁 on somebody who leans on a wall
  try { A.init(); } catch (e) { /* what it shows */ } G.vfx.rise = () => {}; for (const k of ['debris', 'dust']) G.fx[k] = () => {}; G.combat.walls = G.combat.walls || [];
  const near = (b) => { w.pp = true; try { return !w.boxFree(P.pos.x - 0.35 - b, P.pos.y + 0.6, P.pos.z - 0.35 - b, P.pos.x + 0.35 + b, P.pos.y + 1.6, P.pos.z + 0.35 + b); } finally { w.pp = false; } };
  let set = 0, held = 0;
  for (let i = 0; i < 3000 && set < 60; i++) {
    const [x, y, z] = spot(); w.pp = true; const g = w.groundAt(new V3(x, y + 0.3, z), P.hw, 2); w.pp = false; if (!(g > -50)) continue; S.put(x, g, z); if (P.crouching || S.embed(0.03) || !near(0.25)) continue;
    const an = rnd() * Math.PI, ux = Math.cos(an), uz = Math.sin(an), s = (rnd() * 2 - 1) * 1.8, t = (rnd() * 2 - 1) * 0.6, cx = P.pos.x + ux * s - uz * t, cz = P.pos.z + uz * s + ux * t, fl = w.floorBelow(cx, P.pos.y + 0.6, cz);
    if (!(Math.abs(fl - P.pos.y) < 0.4) || !A.wallFits(cx, fl, cz, ux, uz, 1.9, 0.3, 3)) continue;
    const q = P.pos, wl = A.stoneWall(cx, fl, cz, ux, uz, 1.9, 0.3, 3, 10, { net: true });
    if (wl.cols.some((c) => q.x + 0.32 > c.x0 && q.x - 0.32 < c.x1 && q.z + 0.32 > c.z0 && q.z - 0.32 < c.z1 && q.y + 1.7 > c.y0 && q.y + 0.06 < c.y1)) { set++; for (let k = 0; k < 90; k++) { wl.tick(1 / 60); S.frame(1 / 60); } if (S.embed(0.03)) held++; }
    A.dropWall(wl);
  }
  if (set < 40) fails.push(`only ${set} slabs could be set down`); if (held > set * 0.05) fails.push(`a slab set down on somebody by a wall held them ${held} times of ${set}`); note += `${set} slabs, ${held} held`;
}
let n = 0; for (const q of JSON.parse(argv[1])) { if (q[0] === 'moves') moves(q[1], q[2], q[3]); else { area(...q); n++; } }
console.log('\nPART ' + JSON.stringify({ n, shrines, fails, note })); process.exit(0);
