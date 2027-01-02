'use strict';
// The tower being built, laid out seed by seed (js/field_highrise.js), without a browser. In every area:
//   - on foot, no grapple and none of the loads or hoists: every gate, every chest, every floor; each cell reached leads back;
//   - the boxes lie where the floors are drawn; no floor is missing under a body;
//   - from places all over it eight ways off at a run with jumps: nobody ends in a wall, through one or held fast; who goes over an edge is
//     back on firm ground;
//   - the loads and hoists pass over the open well only, clear of everything that stands; whoever is on one, at its rim, beside it, under
//     it or above it as it moves: never inside a body, never thrown; who stands still on one is carried the whole way;
//   - the gates: in the north wall, seen from the floor before them, and from the start: how many of them are.
// Then the other places (shop, event, shrine, forge, alchemy, the guardian's): made, their gates reached, the guardian's floor empty.
//   node tests/highrise_check.js [-n 30] [-v] [first seed]     (exit code 0 = all fine)
const { spawnSync } = require('child_process');
const argv = process.argv.slice(2), at = argv.indexOf('-n'), N = at >= 0 ? +argv[at + 1] : 30, VERB = argv.includes('-v'), FIRST = +(argv.find((a, i) => /^\d+$/.test(a) && (at < 0 || i !== at + 1)) || 0);
if (argv[0] !== '--part') {
  const fails = [], sum = { areas: 0, runs: 0, rides: 0, falls: 0, seenAll: 0, gates: 0, lay: {} };
  for (let i = 0; i < N; i += 5) {
    const r = spawnSync(process.execPath, ['--max-old-space-size=1800', __filename, '--part', String(FIRST + i), String(FIRST + Math.min(N, i + 5))], { encoding: 'utf8', maxBuffer: 16 << 20, timeout: 900000 }), m = /^PART (.*)$/m.exec(r.stdout || '');
    if (!m) { fails.push(`seeds from ${FIRST + i}: ended with ${r.status}: ${String(r.stderr || r.stdout).slice(-500)}`); continue; }
    const o = JSON.parse(m[1]); fails.push(...o.fails); for (const k of ['areas', 'runs', 'rides', 'falls', 'seenAll', 'gates']) sum[k] += o[k]; for (const k in o.lay) sum.lay[k] = (sum.lay[k] || 0) + o.lay[k]; if (VERB) for (const s of o.notes) console.log(s);
  }
  console.log(`${sum.areas} areas (${Object.entries(sum.lay).map((e) => e.join(' ')).join(', ')}), ${sum.runs} runs, ${sum.falls} of them over an edge, ${sum.rides} times with a load or a hoist; from the start ${sum.seenAll} of ${sum.gates} gates are seen`);
  console.log(fails.length ? fails.map((f) => 'FAIL ' + f).join('\n') + `\nHIGHRISE CHECK FAILED (${fails.length})` : 'HIGHRISE CHECK PASSED'); process.exit(fails.length ? 1 : 0);
}
const S = require('./headless/game.js'), { G, THREE } = S, V3 = THREE.Vector3, P = G.player, DT = 1 / 60, fails = [], notes = [], lay = {}; let areas = 0, runs = 0, rides = 0, falls = 0, seenAll = 0, gates = 0;
const KINDS = ['combat', 'elite', 'defense', 'feast', 'combat', 'cursed'], K = S.K, keys = (...k) => { K.down.clear(); for (const q of k) K.down.add(q); };
const xyz = (w, i) => { const c = i % w.N; return [c % w.Wn - w.xo + 0.5, w.nf[i], ((c / w.Wn) | 0) - w.zo + 0.5]; }, T = G.Highrise.T, heal = () => { if (P.hp < P.stats.maxHp * 0.6) P.hp = P.stats.maxHp; };
function one(seed) {
  const kind = KINDS[seed % KINDS.length], n = [3, 6, 9][seed % 3], name = `${kind} ${seed}`, bad = (s) => { if (fails.length < 60) fails.push(name + ': ' + s); }, rng = new G.RNG(seed * 31 + 7), t0 = Date.now();
  G.FieldGen.forceLayout.highrise = seed < 300 ? G.Highrise.LAYOUTS[seed % 3] : undefined;
  let w; try { w = S.area(n, kind, 'highrise', (seed * 2654435761 + 97) >>> 0); S.enter(w); } catch (e) { bad('threw ' + String(e.stack).split('\n').slice(0, 4).join(' | ')); return; }
  const ms = Date.now() - t0; areas++; lay[w.layout] = (lay[w.layout] || 0) + 1; if (w.field !== 'highrise' || !w.hrPlan) { bad('laid out as ' + w.field); return; }
  const R = w.reachMask, Pn = w.hrPlan, fl = Pn.fl, near = (x, y, z, r, dy) => { for (let a = 0; a < 16; a++) for (const q of [r, r * 0.6]) { const i = w.navIdx(x + Math.cos(a * 0.3927) * q, z + Math.sin(a * 0.3927) * q, y); if (i >= 0 && R[i] && Math.abs(w.nf[i] - y) < dy) return true; } return false; };
  // ---- on foot
  gates += w.exits.length; for (const e of w.exits) { const i = w.navIdx(e.x, 3.5); if (i < 0 || !R[i]) bad(`the gate at ${e.x} is not reached`); else if (!w.leadsOut(i)) bad(`no way back from the gate at ${e.x}`); }
  let ch = 0; for (const it of w.interactables) if (it.type === 'chest') { ch++; if (!near(it.pos.x, it.pos.y - 0.5, it.pos.z, 1.4, 1.6)) bad(`a chest at ${it.pos.x.toFixed(1)}, ${it.pos.z.toFixed(1)} is not reached`); }
  for (const f of fl) { let a = 0, b = 0; for (let x = f.x0 + 0.5; x < f.x1; x++) for (let z = f.z0 + 0.5; z < f.z1; z++) { const i = w.navIdx(x, z, f.y); if (i < 0 || w.nb[i] || Math.abs(w.nf[i] - f.y) > 0.3) continue; a++; if (R[i]) b++; } if (!b || b < a * 0.97) bad(`the floor ${f.x0}, ${f.z0} to ${f.x1}, ${f.z1} at ${f.y}: ${b} of ${a} m2 reached`); }
  { let off = 0, n1 = 0; for (let k = 0; k < 1500; k++) { const x = rng.next() * w.W, z = rng.next() * w.D, h = T.floorAt(fl, x, z); if (h === null || !w.boxFree(x - 0.05, h + 0.4, z - 0.05, x + 0.05, h + 1.5, z + 0.05)) continue; n1++; if (Math.abs(w.floorBelow(x, h + 0.35, z) - h) > 0.3) off++; } if (off > n1 * 0.01) bad(`${off} of ${n1} places: the floor drawn is not the one that is felt`); }
  const cells = { floor: [], up: [], edge: [] }; let high = 0, stuckIn = 0, open = 0; const sl = [];
  for (let i = 0; i < R.length; i++) { if (!R[i] || w.nb[i]) continue; const [x, y, z] = xyz(w, i); if (x < 0.4 || z < 0.4 || x > w.W - 0.4 || z > w.D - 0.4) continue; if (y > 2) high++; else open++; if (!w.leadsOut(i)) { stuckIn++; if (sl.length < 4) sl.push([x, +y.toFixed(1), z].join(' ')); } (y > 0.3 ? cells.up : T.firm(fl, x, z, y, 1.2) ? cells.floor : cells.edge).push(i); }
  if (open + high < 3600) bad(`only ${open + high} m2 are reached`); if (stuckIn) bad(`${stuckIn} reached cells do not lead back: ${sl.join('; ')}`);
  // ---- off at a run, eight ways
  const pick = (L, k) => { const o = []; for (let i = 0; i < k && L.length; i++) o.push(L[Math.floor(rng.next() * L.length)]); return o; };
  for (const i of [...pick(cells.floor, 14), ...pick(cells.edge, 14), ...pick(cells.up, 14)]) {
    const [x, y, z] = xyz(w, i); S.put(x, y, z); if (S.embed(0.05)) continue;
    for (let a = 0; a < 8; a++) {
      S.put(x, y, z); P.yaw = a * Math.PI / 4 + 0.13; keys('forward', 'sprint'); let why = '', gone = false;
      for (let f = 0; f < 100 || (P.pos.y < -0.5 && f < 260); f++) { if (f % 34 === 20) K.hit.add('jump'); S.frame(DT); heal(); const p = P.pos; if (p.y < w.killY + 1) { gone = true; break; } if ((p.z < -0.05 || p.z > w.D + 0.05) && !w.exits.some((e) => Math.abs(e.x - p.x) < 2.5) && Math.abs(p.x - w.W / 2) > 4.7 && p.y > -1) { why = 'through an end wall'; break; } }
      if (gone) { falls++; keys(); for (let f = 0; f < 110; f++) S.frame(DT); const p = P.pos; heal(); if (!P.grounded || p.y < -1) why = 'not brought back from the drop'; else if (T.floorAt(fl, p.x, p.z, p.y + 0.3) === null) why = 'brought back onto something that moves'; }
      runs++; if (!why && S.embed(0.05)) { keys(); for (let f = 0; f < 24; f++) S.frame(DT); if (S.embed(0.05)) why = 'in a wall'; }
      if (!why && a % 3 === 0) { keys('forward', 'sprint'); const q = P.pos.clone(); let far = 0; for (let b = 0; b < 8 && far < 0.5; b++) { P.yaw = b * Math.PI / 4; for (let f = 0; f < 26; f++) { if (f === 3) K.hit.add('jump'); S.frame(DT); far = Math.max(far, Math.hypot(P.pos.x - q.x, P.pos.z - q.z)); } } if (far < 0.5) why = 'held fast'; }
      if (why) bad(`from ${x}, ${y.toFixed(1)}, ${z} by ${a * 45}: ${why} at ${P.pos.x.toFixed(2)}, ${P.pos.y.toFixed(2)}, ${P.pos.z.toFixed(2)}`);
    }
  }
  keys(); moves(w, rng, bad);
  // ---- the gates
  let blk = ''; const see = (a, b) => { const d = new V3().subVectors(b, a), L = d.length(); d.normalize(); const h = w.raycast(a, d, L); if (h && h.t <= L - 0.4) blk = `${h.t.toFixed(1)} m off`; return !h || h.t > L - 0.4; };
  for (const e of w.exits) { if (e.z > 1) bad(`a gate not in the north wall: ${e.x}, ${e.z}`); if ([6, 14, 22].some((d) => see(new V3(w.W / 2, 1.62, w.D - d), new V3(e.x, 8.6, 1.8)))) seenAll++; let n1 = 0; for (const [x, z] of [[w.W / 2, 14], [w.W / 2 - 10, 14], [w.W / 2 + 10, 14], [e.x, 13], [e.x - 5, 11], [e.x + 5, 11]]) if (see(new V3(x, 1.62, z), new V3(e.x, 5.2, 0.9))) n1++; if (n1 < 4) bad(`the gate at ${e.x} is seen from ${n1} of 6 places (${blk})`); }
  // ---- where foes come in
  for (let k = 0; k < 40; k++) { const q = w.randomOpenCell(rng); if (!q) { bad('no cell for a foe'); break; } const x = q.x, z = q.z, y = q.y || 0; if (!w.boxFree(x - 0.4, y + 0.5, z - 0.4, x + 0.4, y + 1.8, z + 0.4) || !T.firm(fl, x, z, y, 0.9)) { bad(`a foe comes in badly at ${x}, ${y}, ${z}`); break; } }
  notes.push(`${name} ${w.layout}: ${w.W} x ${w.D}, ${w.colliders.length} boxes, ${ch} chests, low ground ${open}, over 2 m ${high}, ${w.movers.length} on the move, ${ms} ms`);
}
// the loads and the hoists
function moves(w, rng, bad) {
  const fl = w.hrPlan.fl, set = (m, t) => { m.t = t; G.FieldGen.tickMovers(w, 1e-6); G.FieldGen.tickMovers(w, 1e-6); };
  if (w.movers.length < 3) bad(`only ${w.movers.length} things move`);
  for (const m of w.movers) {
    const c = m.col, H = !!m.dy, nm = H ? 'a hoist' : 'a load';
    // (the whole of its way: nothing in it, no floor in it)
    for (let k = 0; k <= 20; k++) { set(m, m.period * k / 40); const hit = w.query(c.x0, c.y0, c.z0, c.x1, c.y1 + 2, c.z1).find((q) => q !== c && !q.ghost && !q.bars && q.x0 < c.x1 - 1e-3 && q.x1 > c.x0 + 1e-3 && q.z0 < c.z1 - 1e-3 && q.z1 > c.z0 + 1e-3 && q.y0 < c.y1 + 2 && q.y1 > c.y0); if (hit) { bad(`${nm} runs into ${[hit.x0, hit.y0, hit.z0, hit.x1, hit.y1, hit.z1].map((v) => v.toFixed(1)).join(' ')}`); break; } if (fl.some((f) => f.x0 < c.x1 - 1e-3 && f.x1 > c.x0 + 1e-3 && f.z0 < c.z1 - 1e-3 && f.z1 > c.z0 + 1e-3)) { bad(`${nm} passes over or under a floor`); break; } }
    for (let k = 0; k < 12; k++) {
      const a = rng.next(), b = rng.next(), t = rng.next(), kind = ['on', 'rim', 'side', 'under', 'air', 'shore'][k % 6], walk = k % 4 === 3; set(m, m.period * t); let x = c.x0 + (c.x1 - c.x0) * a, z = c.z0 + (c.z1 - c.z0) * b, y = c.y1;
      if (kind === 'rim') { if (a < 0.5) x = a < 0.25 ? c.x0 - 0.15 : c.x1 + 0.15; else z = b < 0.5 ? c.z0 - 0.15 : c.z1 + 0.15; } else if (kind === 'side') { x = a < 0.5 ? c.x0 - 0.45 : c.x1 + 0.45; y = c.y0 - 1 + 1.2 * b; } else if (kind === 'under') y = c.y0 - 2.1 - b; else if (kind === 'air') y = c.y1 + 1 + 2 * b; else if (kind === 'shore') { const L = w.hrPlan.open.filter((o) => Math.hypot(o.x - (c.x0 + c.x1) / 2, o.z - (c.z0 + c.z1) / 2) < 24), o = L[Math.floor(a * L.length)]; if (!o) continue; x = o.x + (b - 0.5) * 1.2; z = o.z + (t - 0.5) * 1.2; y = o.y; }
      S.put(x, y, z); if (S.embed(0.05) && kind !== 'rim') continue; rides++; P.yaw = rng.next() * 6.28; keys(...(walk ? ['forward'] : [])); let held = 0, why = '';
      for (let f = 0; f < 480 && !why; f++) { if (walk && f % 70 === 40) K.hit.add('jump'); if (f % 120 === 119) P.yaw += 1; const q = P.pos.clone(); S.frame(DT); heal(); if (S.embed(0.06)) { if (++held > 20) why = 'held inside something'; } else held = 0; if (Math.hypot(P.pos.x - q.x, P.pos.z - q.z) > 1.2 && q.y > w.killY + 3 && Math.abs(P.pos.y - q.y) < 4) why = 'thrown'; }
      keys(); if (why) bad(`${kind} ${nm} at ${t.toFixed(2)} of its way: ${why} at ${P.pos.x.toFixed(2)}, ${P.pos.y.toFixed(2)}, ${P.pos.z.toFixed(2)}`);
    }
    set(m, 0); S.put(c.x0 + 0.5, c.y1, c.z0 + 0.5); rides++; let off = 0; for (let f = 0; f < m.period * 60; f++) { S.frame(DT); if (Math.abs(P.pos.y - c.y1) > 0.15 || P.pos.x < c.x0 - 0.3 || P.pos.x > c.x1 + 0.3) off++; } if (off > 2) bad(`who stands on ${nm} is not carried (${off} frames off it)`);
    for (let k = 0; k < 30; k++) { const r = [0.4, 0.6, 1.2][k % 3], h = [1.8, 2.4, 3][k % 3], s = k % 2 ? 1 : -1, p = new V3(H ? rng.range(c.x0 - 0.6, c.x1 + 0.6) : m.dx * s > 0 ? c.x1 + r * 0.5 : c.x0 - r * 0.5, rng.range(c.y0 - h * 0.5, c.y1 - 0.01), rng.range(c.z0, c.z1)); rides++; G.Highrise.meet(w, m, p, r, h, H ? 0 : 0.03 * s * Math.sign(m.dx), H ? 0.03 * s : 0, DT, k % 5 === 0, false); if (p.x + r > c.x0 + 1e-4 && p.x - r < c.x1 - 1e-4 && p.z + r > c.z0 + 1e-4 && p.z - r < c.z1 - 1e-4 && p.y < c.y1 - 2e-3 && p.y + h > c.y0 + 2e-3) bad(`a body is left inside ${nm}`); }
  }
}
function others(seed) {
  for (const k of ['shop', 'event', 'shrine', 'forge', 'alchemy', 'boss']) { let w; try { w = S.area(k === 'boss' ? 10 : 7, k, 'highrise', seed * 77 + 5); S.enter(w); } catch (e) { fails.push(`${k} ${seed}: threw ` + String(e.stack).split('\n').slice(0, 4).join(' | ')); continue; }
    const R = w.reachMask; if (!w._hr) fails.push(`${k} ${seed}: not of this field`); if (R) for (const e of w.exits) { const i = w.navIdx(e.x, 3.5); if (i < 0 || !R[i]) fails.push(`${k} ${seed}: the gate at ${e.x} is not reached`); } if (k === 'boss' && !w.boxFree(38 - 15, 0.1, 36 - 15, 38 + 15, 11, 36 + 15)) fails.push(`boss ${seed}: something stands in the middle`); notes.push(`${k} ${seed}: ${w.W} x ${w.D}, ${w.colliders.length} boxes`); }
}
for (let s = +argv[1]; s < +argv[2]; s++) one(s);
if (+argv[1] % 10 === 0) others(+argv[1]);
console.log('PART ' + JSON.stringify({ fails, notes, lay, areas, runs, rides, falls, seenAll, gates }));
