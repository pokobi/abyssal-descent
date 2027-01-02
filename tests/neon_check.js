'use strict';
// The neon town laid out seed by seed (js/field_neon.js), without a browser (about two minutes for 30). In every area:
//   - from the start on foot, no grapple: every gate, every chest, the railway's deck on both sides of the track, each roof that has a way up;
//     from each of them the way leads back (the roof of a shrine left out: one jumps off it);
//   - from places all over it - by walls, on the flights, roofs, footbridges, the deck - eight ways off at a run with jumps: nobody ends in
//     a wall, under the ground, out of the town or held fast;
//   - the train: where it is drawn is where it strikes; whoever stands on the track is struck once and put out of it on a clear spot; a foe too;
//     its warning comes 4 s and more ahead; nothing stands in its way;
//   - the gates: in the north wall, and from the open ground before them the board over each is seen with nothing between.
//   node tests/neon_check.js [-n 30] [-v] [first seed]     (exit code 0 = all fine)
const { spawnSync } = require('child_process');
const argv = process.argv.slice(2), at = argv.indexOf('-n'), N = at >= 0 ? +argv[at + 1] : 30, VERB = argv.includes('-v'), FIRST = +(argv.find((a, i) => /^\d+$/.test(a) && (at < 0 || i !== at + 1)) || 0);
if (argv[0] !== '--part') {
  const fails = [], sum = { areas: 0, runs: 0, trains: 0, lay: {} };
  for (let i = 0; i < N; i += 5) {
    const r = spawnSync(process.execPath, ['--max-old-space-size=1800', __filename, '--part', String(FIRST + i), String(FIRST + Math.min(N, i + 5))], { encoding: 'utf8', maxBuffer: 16 << 20, timeout: 280000 }), m = /^PART (.*)$/m.exec(r.stdout || '');
    if (!m) { fails.push(`seeds from ${FIRST + i}: ended with ${r.status}: ${String(r.stderr || r.stdout).slice(-500)}`); continue; }
    const o = JSON.parse(m[1]); fails.push(...o.fails); sum.areas += o.areas; sum.runs += o.runs; sum.trains += o.trains; for (const k in o.lay) sum.lay[k] = (sum.lay[k] || 0) + o.lay[k]; if (VERB) for (const s of o.notes) console.log(s);
  }
  console.log(`${sum.areas} areas (${Object.entries(sum.lay).map((e) => e.join(' ')).join(', ')}), ${sum.runs} runs, ${sum.trains} trains`);
  console.log(fails.length ? fails.map((f) => 'FAIL ' + f).join('\n') + `\nNEON CHECK FAILED (${fails.length})` : 'NEON CHECK PASSED'); process.exit(fails.length ? 1 : 0);
}
const S = require('./headless/game.js'), { G, THREE } = S, V3 = THREE.Vector3, P = G.player, DT = 1 / 60, fails = [], notes = [], lay = {}; let areas = 0, runs = 0, trains = 0;
const KINDS = ['combat', 'elite', 'defense', 'feast', 'combat', 'cursed'], K = S.K, keys = (...k) => { K.down.clear(); for (const q of k) K.down.add(q); };
const xyz = (w, i) => { const c = i % w.N; return [c % w.Wn - w.xo + 0.5, w.nf[i], ((c / w.Wn) | 0) - w.zo + 0.5]; };
function one(seed) {
  const kind = KINDS[seed % KINDS.length], n = [3, 6, 9][seed % 3], name = `${kind} ${seed}`, bad = (s) => { if (fails.length < 60) fails.push(name + ': ' + s); }, rng = new G.RNG(seed * 31 + 7);
  let w; try { w = S.area(n, kind, 'neon', (seed * 2654435761 + 97) >>> 0); S.enter(w); } catch (e) { bad('threw ' + String(e.stack).split('\n').slice(0, 3).join(' | ')); return; }
  areas++; lay[w.layout] = (lay[w.layout] || 0) + 1; if (w.field !== 'neon' || !w.neonTrain) { bad('laid out as ' + w.field); return; }
  const R = w.reachMask, m = w.neonTrain, NN = G.Neon, RW = NN.RAIL;
  // ---- on foot
  for (const e of w.exits) { const i = w.navIdx(e.x, 3.5); if (i < 0 || !R[i]) bad(`the gate at ${e.x} is not reached`); else if (!w.leadsOut(i)) bad(`no way back from the gate at ${e.x}`); }
  let ch = 0; for (const it of w.interactables) if (it.type === 'chest') { ch++; let ok = false; for (let a = 0; a < 8 && !ok; a++) { const i = w.navIdx(it.pos.x + Math.cos(a * 0.785) * 1.4, it.pos.z + Math.sin(a * 0.785) * 1.4, it.pos.y); ok = i >= 0 && !!R[i] && Math.abs(w.nf[i] - (it.pos.y - 0.5)) < 1.6; } if (!ok) bad(`a chest at ${it.pos.x.toFixed(1)}, ${it.pos.z.toFixed(1)} is not reached`); }
  const deck = [0, 0], cells = { floor: [], up: [], edge: [] }; let roofs = 0, stuckIn = 0;
  for (let i = 0; i < R.length; i++) { if (!R[i] || w.nb[i]) continue; const [x, y, z] = xyz(w, i); if (x < 0.4 || z < 0.4 || x > w.W - 0.4 || z > w.D - 0.4) continue; if (Math.abs(y - RW.Y) < 0.2 && Math.abs(z - m.zr) < RW.HW) deck[z > m.zr ? 1 : 0]++; if (y > 5.5 && Math.abs(z - m.zr) > RW.HW + 3) roofs++; if (!w.leadsOut(i) && !(y > 3 && y < 4.4)) stuckIn++; (y > 0.6 ? cells.up : w.boxFree(x - 1.1, y + 0.3, z - 1.1, x + 1.1, y + 1.6, z + 1.1) ? cells.floor : cells.edge).push(i); }
  if (deck[0] < 60 || deck[1] < 60) bad(`the railway's deck: ${deck} cells reached`); if (roofs < 80) bad(`only ${roofs} m2 of roofs reached`); if (stuckIn) bad(`${stuckIn} reached cells do not lead back`);
  // ---- off at a run, eight ways
  const pick = (L, k) => { const o = []; for (let i = 0; i < k && L.length; i++) o.push(L[Math.floor(rng.next() * L.length)]); return o; }; let held = 0;
  for (const i of [...pick(cells.floor, 6), ...pick(cells.edge, 16), ...pick(cells.up, 18)]) {
    const [x, y, z] = xyz(w, i); S.put(x, y, z); if (S.embed(0.05)) continue;
    for (let a = 0; a < 8; a++) {
      S.put(x, y, z); P.yaw = a * Math.PI / 4 + 0.13; m.t = 9; keys('forward', 'sprint'); let why = '';
      for (let f = 0; f < 100; f++) { if (f % 34 === 20) K.hit.add('jump'); S.frame(DT); const p = P.pos; if (p.y < -0.4) why = 'under the ground'; else if (p.x < -0.05 || p.x > w.W + 0.05 || p.z > w.D + 0.05 || (p.z < -0.05 && !w.exits.some((e) => Math.abs(e.x - p.x) < 2.5))) why = 'out of the town'; if (why) break; }
      runs++; if (!why && S.embed(0.05)) why = 'in a wall';
      if (!why && a % 3 === 0) { const q = P.pos.clone(); let far = 0; for (let b = 0; b < 8 && far < 0.5; b++) { P.yaw = b * Math.PI / 4; for (let f = 0; f < 26; f++) { if (f === 3) K.hit.add('jump'); S.frame(DT); far = Math.max(far, Math.hypot(P.pos.x - q.x, P.pos.z - q.z)); } } if (far < 0.5) { why = 'held fast'; held++; } }
      if (why) bad(`from ${x}, ${y.toFixed(1)}, ${z} by ${a * 45}: ${why} at ${P.pos.x.toFixed(2)}, ${P.pos.y.toFixed(2)}, ${P.pos.z.toFixed(2)}`);
    }
  }
  keys(); void held;
  // ---- the train
  const c = m.col, sim = (dt) => G.FieldGen.tickMovers(w, dt), hurt0 = G.combat.damagePlayer; let warnAt = -1, on = -1, offs = 0;
  S.put(w.W / 2, 0, w.D - 6); m.t = 0; for (let f = 0; f < m.period * 60; f++) { sim(DT); const q = NN.trainAt(w, m.t); if (q.warn > 0 && warnAt < 0) warnAt = f * DT; if (c.alive && c.x1 > 0 && c.x0 < w.W && on < 0) on = f * DT; if (c.alive && (Math.abs(c.x0 - q.x0) > 0.3 || Math.abs(c.x1 - q.x1) > 0.3)) offs++; }
  if (warnAt < 0 || on - warnAt < 4) bad(`warned ${(on - warnAt).toFixed(1)} s ahead`); if (offs) bad(`its box is off its body for ${offs} frames`);
  { c.alive = false; const q = w.query(0.1, RW.YT + 0.45, m.zr - NN.TRAIN.hw, w.W - 0.1, RW.YT + 3.9, m.zr + NN.TRAIN.hw).filter((k) => k !== c && k.alive !== false && !k.ghost); if (q.length) bad(`something stands on the track: ${q.slice(0, 3).map((k) => [k.x0, k.y0, k.z0].map((v) => v.toFixed(1)).join(' ')).join('; ')}`); }
  for (const [x, dz] of [[8, -1.2], [20, 0.4], [41, 0], [60, 1.3], [77, -0.3]]) {
    let hits = 0; G.combat.damagePlayer = () => { hits++; }; S.put(x, RW.YT, m.zr + dz); m.t = 0; let inside = 0;
    for (let f = 0; f < m.period * 60; f++) { const t0 = P.pos.clone(); sim(DT); S.frame(DT); if (c.alive && S.embed(0.12)) inside++; void t0; } trains++;
    if (hits !== 1) bad(`on the track at ${x}: struck ${hits} times`); if (S.embed(0.05)) bad(`put into something from the track at ${x}: ${P.pos.x.toFixed(1)}, ${P.pos.y.toFixed(1)}, ${P.pos.z.toFixed(1)}`); if (inside > 20) bad(`in the train for ${inside} frames at ${x}`);
  }
  G.combat.damagePlayer = hurt0;
  { const D = Object.values(G.ENEMIES).find((q) => q.hp > 60 && !q.fly && !q.field), e = G.enemies.spawn(D, 3, new V3(56, RW.YT + 0.05, m.zr)); e.state = 'idle'; e.update = () => {}; const hit = [], d0 = G.combat.damageEnemy; G.combat.damageEnemy = function (q) { const r = d0.apply(this, arguments); if (q === e) hit.push(r); return r; }; m.t = 0; S.put(20, 0, w.D - 6); for (let f = 0; f < m.period * 30; f++) { sim(DT); e.pos.set(56, RW.YT + 0.05, m.zr); } G.combat.damageEnemy = d0; if (hit.length !== 1 || !(hit[0] > 1)) bad(`a foe on the track: struck in one passing: ${hit.join(' ') || 'never'}`); G.enemies.clear(); }
  // ---- the gates
  const see = (a, b) => { const d = new V3().subVectors(b, a), L = d.length(); d.normalize(); const h = w.raycast(a, d, L); return !h || h.dist === undefined ? !h : h.dist > L - 0.4; };
  for (const e of w.exits) { if (e.z > 1) bad(`a gate not in the north wall: ${e.x}, ${e.z}`); let n1 = 0; for (const [x, z] of [[w.W / 2, 14], [w.W / 2 - 14, 14], [w.W / 2 + 14, 14], [e.x, 15], [e.x - 6, 12], [e.x + 6, 12]]) if (see(new V3(x, 1.62, z), new V3(e.x, 5.2, 0.9))) n1++; if (n1 < 6) bad(`the gate at ${e.x} is seen from ${n1} of 6 places`); }
  notes.push(`${name} ${w.layout}: ${w.W} x ${w.D}, ${w.colliders.length} boxes, ${ch} chests, roofs ${roofs}, deck ${deck}, train ${(on - warnAt).toFixed(1)} s ahead`);
}
for (let s = +argv[1]; s < +argv[2]; s++) one(s);
console.log('PART ' + JSON.stringify({ fails, notes, lay, areas, runs, trains }));
