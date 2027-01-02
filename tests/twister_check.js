'use strict';
// The whirlwind laid out seed by seed (js/field_twister.js), without a browser (about five minutes for 30). In every area:
//   - from the start on foot: every gate, every chest, every piece, its house; over everything that lies across; each cell reached leads back;
//   - what is drawn is what stops you: the ground's height against its boxes, what lies across against its own;
//   - from places all over it, eight ways off at a run with jumps: nobody ends in a wall, under the ground or held fast;
//   - who goes over an edge is carried back by the wind: unhurt, onto firm ground, never through anything on the way, in under WAIT s,
//     whether the keys are let go or held the same way all the while (the second throw sets you down);
//   - foes that a blow sends over come back alive; a pass over every way the wind knows, its boxes looked at again;
//   - the gates: in the north wall, seen from the open ground before them, and from the start: how many are, and how many of their lamps.
// Then the other places (shop, event, shrine, forge, alchemy, the guardian's): made, their gates reached.
//   node tests/twister_check.js [-n 30] [-v] [first seed]     (exit code 0 = all fine)
const { spawnSync } = require('child_process');
const argv = process.argv.slice(2), at = argv.indexOf('-n'), N = at >= 0 ? +argv[at + 1] : 30, VERB = argv.includes('-v'), FIRST = +(argv.find((a, i) => /^\d+$/.test(a) && (at < 0 || i !== at + 1)) || 0);
const SUMS = ['areas', 'runs', 'ways', 'falls', 'held', 'foes', 'seenAll', 'masts', 'gates', 'arcs'];
if (argv[0] !== '--part') {
  const fails = [], sum = { lay: {}, longest: 0 }; for (const k of SUMS) sum[k] = 0;
  for (let i = 0; i < N; i += 5) {
    const r = spawnSync(process.execPath, ['--max-old-space-size=1800', __filename, '--part', String(FIRST + i), String(FIRST + Math.min(N, i + 5))], { encoding: 'utf8', maxBuffer: 16 << 20, timeout: 900000 }), m = /^PART (.*)$/m.exec(r.stdout || '');
    if (!m) { fails.push(`seeds from ${FIRST + i}: ended with ${r.status}: ${String(r.stderr || r.stdout).slice(-500)}`); continue; }
    const o = JSON.parse(m[1]); fails.push(...o.fails); for (const k of SUMS) sum[k] += o[k]; sum.longest = Math.max(sum.longest, o.longest); for (const k in o.lay) sum.lay[k] = (sum.lay[k] || 0) + o.lay[k]; if (VERB) for (const s of o.notes) console.log(s);
  }
  console.log(`${sum.areas} areas (${Object.entries(sum.lay).map((e) => e.join(' ')).join(', ')}), ${sum.ways} ways across, ${sum.runs} runs, ${sum.falls} of them over an edge (${sum.held} with the keys held), the longest ${sum.longest.toFixed(1)} s in the wind; ${sum.foes} foes brought back; ${sum.arcs} ways of the wind clear; from the start ${sum.seenAll} of ${sum.gates} gates are seen, the lamps over ${sum.masts}`);
  console.log(fails.length ? fails.map((f) => 'FAIL ' + f).join('\n') + `\nTWISTER CHECK FAILED (${fails.length})` : 'TWISTER CHECK PASSED'); process.exit(fails.length ? 1 : 0);
}
const S = require('./headless/game.js'), { G, THREE } = S, V3 = THREE.Vector3, P = G.player, DT = 1 / 60, WAIT = 8, fails = [], notes = [], lay = {}, C = { longest: 0 }; for (const k of SUMS) C[k] = 0;
const KINDS = ['combat', 'elite', 'defense', 'feast', 'combat', 'cursed'], K = S.K, keys = (...k) => { K.down.clear(); for (const q of k) K.down.add(q); };
const xyz = (w, i) => { const c = i % w.N; return [c % w.Wn - w.xo + 0.5, w.nf[i], ((c / w.Wn) | 0) - w.zo + 0.5]; };
function one(seed) {
  const kind = KINDS[seed % KINDS.length], n = [3, 6, 9][seed % 3], name = `${kind} ${seed}`, bad = (s) => { if (fails.length < 60) fails.push(name + ': ' + s); }, rng = new G.RNG(seed * 31 + 7), t0 = Date.now();
  let w; try { w = S.area(n, kind, 'twister', (seed * 2654435761 + 97) >>> 0); S.enter(w); } catch (e) { bad('threw ' + String(e.stack).split('\n').slice(0, 4).join(' | ')); return; }
  const ms = Date.now() - t0; C.areas++; lay[w.layout] = (lay[w.layout] || 0) + 1; if (w.field !== 'twister' || !w.twPlan) { bad('laid out as ' + w.field); return; }
  const R = w.reachMask, A = w.twLand, Pn = w.twPlan, near = (x, y, z, r, dy) => { for (let a = 0; a < 16; a++) for (const q of [r, r * 0.6]) { const i = w.navIdx(x + Math.cos(a * 0.3927) * q, z + Math.sin(a * 0.3927) * q, y); if (i >= 0 && R[i] && Math.abs(w.nf[i] - y) < dy) return true; } return false; };
  // ---- on foot
  C.gates += w.exits.length; for (const e of w.exits) { const i = w.navIdx(e.x, 3.5); if (i < 0 || !R[i]) bad(`the gate at ${e.x} is not reached`); else if (!w.leadsOut(i)) bad(`no way back from the gate at ${e.x}`); }
  let ch = 0; for (const it of w.interactables) if (it.type === 'chest') { ch++; if (!near(it.pos.x, it.pos.y - 0.5, it.pos.z, 1.4, 1.6)) bad(`a chest at ${it.pos.x.toFixed(1)}, ${it.pos.z.toFixed(1)} is not reached`); }
  let houses = 0; for (const b of Pn.blocks) { let k = 0, m = 0; for (let x = Math.ceil(b.cx - b.hx + 2) + 0.5; x < b.cx + b.hx - 2; x++) for (let z = Math.ceil(b.cz - b.hz + 2) + 0.5; z < b.cz + b.hz - 2; z++) { const i = w.navIdx(x, z, b.y); if (i < 0 || w.nb[i] || Math.abs(w.nf[i] - b.y) > 0.1) continue; m++; if (R[i]) k++; } if (k < 40 || k < m * 0.9) bad(`${b.id} at ${b.y} m: ${k} of ${m} open cells reached`);
    if (b.house) { houses++; const h = b.house, a = (y) => { let q = 0; for (let x = h.x - h.hw + 0.8; x < h.x + h.hw - 0.7; x++) for (let z = h.z - h.hd + 0.8; z < h.z + h.hd - 0.7; z++) { const i = w.navIdx(x, z, y); if (i >= 0 && R[i] && Math.abs(w.nf[i] - y) < 0.3) q++; } return q; }; if (a(h.y) < (h.shop ? 5 : 12)) bad(`the house on ${b.id} is not entered (${a(h.y)})`); if (h.two && a(h.y + 3.25) < 10) bad(`the upper floor on ${b.id} is not reached (${a(h.y + 3.25)})`); } }
  if (houses < 3) bad(`only ${houses} houses`);
  for (const b of w.twLinks) {
    C.ways++; const pt = (u, d) => (b.ax === 'x' ? [u, b.c + d] : [b.c + d, u]), nm = `the ${b.st} along ${b.ax} from ${b.u0.toFixed(1)} to ${b.u1.toFixed(1)} at ${b.c.toFixed(1)}`; let worst = 0, shut = 0; const e = b.hw - 0.45;
    for (let k = 1; k < 30; k++) for (const d of [-e, 0, e]) { const u = b.u0 + (b.u1 - b.u0) * k / 30, [x, z] = pt(u, d), h = G.Twister.deck(b, u), f = w.floorBelow(x, h + 0.5, z); worst = Math.max(worst, Math.abs(f - h)); if (!w.boxFree(x - 0.3, h + 0.6, z - 0.3, x + 0.3, h + 1.9, z + 0.3)) shut++; }
    if (worst > 0.32) bad(`${nm}: its boxes lie ${worst.toFixed(2)} m off it`); if (shut) bad(`something stands on ${nm}`);
    for (const t of [0.04, 0.5, 0.96]) { const u = b.u0 + (b.u1 - b.u0) * t, [x, z] = pt(u, 0), y = G.Twister.deck(b, u), i = w.navIdx(x, z, y); if (i < 0 || !R[i] || Math.abs(w.nf[i] - y) > 0.6) { bad(`${nm} is not walked`); break; } }
  }
  { let off = 0, n1 = 0, top = 0; for (let k = 0; k < 1500; k++) { const x = rng.next() * w.W, z = rng.next() * w.D, h = A.h(x, z); if (h === null || !w.boxFree(x - 0.05, h + 0.2, z - 0.05, x + 0.05, h + 3, z + 0.05)) continue; n1++; const d = Math.abs(w.floorBelow(x, h + 0.19, z) - h); if (d > top) top = d; if (d > 0.1) off++; } if (off > n1 * 0.02) bad(`the ground drawn lies off its boxes at ${off} of ${n1} places (${top.toFixed(2)} m)`); }
  const cells = { floor: [], up: [], edge: [] }; let high = 0, stuckIn = 0, open = 0; const sl = [];
  for (let i = 0; i < R.length; i++) { if (!R[i] || w.nb[i]) continue; const [x, y, z] = xyz(w, i); if (x < 0.4 || z < 0.4 || x > w.W - 0.4 || z > w.D - 0.4) continue; if (y > 2) high++; else open++; if (!w.leadsOut(i)) { stuckIn++; if (sl.length < 4) sl.push([x, +y.toFixed(1), z].join(' ')); } (!A.whole(x + 1, z) || !A.whole(x - 1, z) || !A.whole(x, z + 1) || !A.whole(x, z - 1) ? cells.up : w.boxFree(x - 1.1, y + 0.6, z - 1.1, x + 1.1, y + 1.6, z + 1.1) ? cells.floor : cells.edge).push(i); }
  if (open + high < 3600) bad(`only ${open + high} m2 are reached`); if (stuckIn) bad(`${stuckIn} reached cells do not lead back: ${sl.join('; ')}`);
  // ---- off at a run, eight ways; over an edge, back with the wind
  const pick = (L, k) => { const o = []; for (let i = 0; i < k && L.length; i++) o.push(L[Math.floor(rng.next() * L.length)]); return o; };
  const ride = (hold) => { const hp = P.hp; let t = 0, why = ''; C.falls++; if (hold) C.held++; else keys(); while (t < WAIT) { S.frame(DT); t += DT; const s = P.updraft; if (s && s.on && s.ph > 0 && S.embed(0.03)) { why = 'carried into something'; break; } if (P.pos.y < w.killY + 1) { why = 'fell past the wind'; break; } if (P.grounded && !(s && s.on) && P.pos.y > -1) break; } C.longest = Math.max(C.longest, t); if (!why && t >= WAIT) why = `not set down in ${WAIT} s`; if (!why && P.hp < hp) why = 'hurt by it'; if (!why) { if (!(Math.abs(w.groundAt(P.pos, 0.35, 0.4) - P.pos.y) < 0.3)) why = 'set down on nothing'; } return why; };
  let m = 0; for (const i of [...pick(cells.floor, 5), ...pick(cells.edge, 16), ...pick(cells.up, 22)]) {
    const [x, y, z] = xyz(w, i); S.put(x, y, z); if (S.embed(0.05)) continue;
    for (let a = 0; a < 8; a++) {
      S.put(x, y, z); P.updraft = null; P.yaw = a * Math.PI / 4 + 0.13; keys('forward', 'sprint'); let why = '', gone = false;
      for (let f = 0; f < 100; f++) { if (f % 34 === 20) K.hit.add('jump'); S.frame(DT); const p = P.pos; if (p.y < -5) { gone = true; break; } if (p.z < -0.05 && !w.exits.some((e) => Math.abs(e.x - p.x) < 2.5)) { why = 'through the north wall'; break; } }
      if (gone) why = ride(m++ % 3 === 0);
      C.runs++; if (!why && S.embed(0.05)) { keys(); for (let f = 0; f < 24; f++) S.frame(DT); if (S.embed(0.05)) why = 'in a wall'; }
      if (!why && a % 3 === 0) { keys('forward', 'sprint'); const q = P.pos.clone(); let far = 0; for (let b = 0; b < 8 && far < 0.5; b++) { P.yaw = b * Math.PI / 4; for (let f = 0; f < 26; f++) { if (f === 3) K.hit.add('jump'); S.frame(DT); far = Math.max(far, Math.hypot(P.pos.x - q.x, P.pos.z - q.z)); } } if (far < 0.5) why = 'held fast'; }
      if (why) bad(`from ${x}, ${y.toFixed(1)}, ${z} by ${a * 45}: ${why} at ${P.pos.x.toFixed(2)}, ${P.pos.y.toFixed(2)}, ${P.pos.z.toFixed(2)}`);
    }
  }
  keys(); P.updraft = null; S.put(w.W / 2, 0, w.D - 5);
  // ---- every way the wind knows, looked at again: the column from under everything, the arc, the place
  const p = new V3(); let shut = 0; const L = w.updraft.look(); if (L.length < 120) bad(`the wind knows ${L.length} ways only`);
  for (const q of L) { C.arcs++; let ok = w.boxFree(q[3] - 0.5, -9, q[4] - 0.5, q[3] + 0.5, q[1] + 3.4, q[4] + 0.5); for (let s = 0; s <= 40 && ok; s++) { w.updraft.arc(q, s / 40, p); if (!w.boxFree(p.x - 0.4, p.y + 0.06, p.z - 0.4, p.x + 0.4, p.y + 1.85, p.z + 0.4)) ok = false; } const i = w.navIdx(q[0], q[2], q[1]); if (!ok || i < 0 || !R[i] || !w.leadsOut(i)) shut++; } if (shut) bad(`${shut} of ${L.length} ways of the wind are not clear`);
  // ---- foes thrown over
  for (let k = 0; k < 6; k++) { let e; try { const q = xyz(w, pick(cells.up, 1)[0]); e = G.enemies.spawn(G.ENEMY_BY_ID[['skeleton_normal', 'hound_normal', 'brute_normal'][k % 3]], 5, new V3(q[0], q[1], q[2]), {}); } catch (er) { bad('a foe: ' + er.message); break; } if (!e) continue; const c = L[Math.floor(rng.next() * L.length)]; e.pos.set(c[3], -6.5, c[4]); e.vel.set(3, -6, 2); let t = 0; for (; t < WAIT && e.alive; t += DT) { e.physics(DT, 0, 0, 0); if (e.grounded && e.pos.y > -1 && !(e.updraft && e.updraft.on)) break; } const f = w.floorBelow(e.pos.x, e.pos.y + 0.3, e.pos.z); if (!e.alive) bad('a foe thrown over an edge died'); else if (t >= WAIT || Math.abs(f - e.pos.y) > 0.3) bad(`a foe thrown over an edge is left at ${e.pos.x.toFixed(1)}, ${e.pos.y.toFixed(1)}, ${e.pos.z.toFixed(1)}`); else C.foes++; }
  // ---- the gates
  let blk = ''; const see = (a, b) => { const d = new V3().subVectors(b, a), l = d.length(); d.normalize(); const h = w.raycast(a, d, l); if (h && h.t <= l - 0.4) blk = `${h.t.toFixed(1)} m off: ` + (h.c ? [h.c.x0, h.c.y0, h.c.z0, h.c.x1, h.c.y1, h.c.z1].map((v) => v.toFixed(1)).join(' ') : ''); return !h || h.t > l - 0.4; };
  for (const e of w.exits) { if (e.z > 1) bad(`a gate not in the north wall: ${e.x}, ${e.z}`); const from = [[w.W / 2, w.D - 6], [w.W / 2, w.D - 11]]; if (from.some(([x, z]) => see(new V3(x, 1.62, z), new V3(e.x, 13.7, 0.6)))) C.seenAll++; if (from.some(([x, z]) => [-1, 1].some((s) => see(new V3(x, 1.62, z), new V3(e.x + s * 4.45, 18.3, 1.3))))) C.masts++; else { const was = blk; let k = 0, of = 0; for (const i of pick(cells.floor, 24)) { const [x, y, z] = xyz(w, i); if (z < 20) continue; of++; if (see(new V3(x, y + 1.62, z), new V3(e.x, 13.7, 0.6)) || [-1, 1].some((s) => see(new V3(x, y + 1.62, z), new V3(e.x + s * 4.45, 18.3, 1.3)))) k++; } if (k < of * 0.5) bad(`neither the gate at ${e.x} nor its lamps are seen from the start (${was}), and from ${k} of ${of} places about the town`); } /* (what an area's own kind sets down - the stones of a curse - may stand in the one line from the start) */ let n1 = 0; for (const [x, z] of [[w.W / 2, 13], [w.W / 2 - 14, 13], [w.W / 2 + 14, 13], [e.x, 13.5], [e.x - 6, 12], [e.x + 6, 12]]) if (see(new V3(x, 1.62, z), new V3(e.x, 5.2, 0.9))) n1++; if (n1 < 5) bad(`the gate at ${e.x} is seen from ${n1} of 6 places (${blk})`); }
  // ---- where foes come in
  for (let k = 0; k < 40; k++) { const q = w.randomOpenCell(rng); if (!q) { bad('no cell for a foe'); break; } const x = q.x, z = q.z, y = q.y || 0; if (!w.boxFree(x - 0.4, y + 0.5, z - 0.4, x + 0.4, y + 1.8, z + 0.4)) { bad(`a foe comes in inside something at ${x}, ${y}, ${z}`); break; } }
  notes.push(`${name} ${w.layout}: ${w.W} x ${w.D}, ${w.colliders.length} boxes, ${ch} chests, low ground ${open}, over 2 m ${high}, ${L.length} ways of the wind, ${ms} ms`);
}
function others(seed) {
  for (const k of ['shop', 'event', 'shrine', 'forge', 'alchemy', 'boss']) { let w; try { w = S.area(k === 'boss' ? 10 : 7, k, 'twister', seed * 77 + 5); S.enter(w); } catch (e) { fails.push(`${k} ${seed}: threw ` + String(e.stack).split('\n').slice(0, 4).join(' | ')); continue; }
    const R = w.reachMask; if (!w._tw) fails.push(`${k} ${seed}: not of this field`); if (w.updraft) fails.push(`${k} ${seed}: a wind where there is no edge`); if (R) for (const e of w.exits) { const i = w.navIdx(e.x, 3.5); if (i < 0 || !R[i]) fails.push(`${k} ${seed}: the gate at ${e.x} is not reached`); } if (k === 'boss') { for (let x = 2; x < 74; x += 2) for (let z = 2; z < 74; z += 2) if (Math.abs(w.floorBelow(x, 0.3, z)) > 0.3) { fails.push(`boss ${seed}: no floor at ${x}, ${z}`); x = 99; break; } for (let a = 0; a < 64; a++) { const x = 38 + Math.cos(a) * (a % 14), z = 36 + Math.sin(a) * (a % 14); if (!w.boxFree(x - 0.5, 0.2, z - 0.5, x + 0.5, 6, z + 0.5)) { fails.push(`boss ${seed}: something in the middle of the hall`); break; } } } notes.push(`${k} ${seed}: ${w.W} x ${w.D}, ${w.colliders.length} boxes`); }
}
for (let s = +argv[1]; s < +argv[2]; s++) one(s);
if (+argv[1] % 10 === 0) others(+argv[1]);
console.log('PART ' + JSON.stringify(Object.assign({ fails, notes, lay }, C)));
