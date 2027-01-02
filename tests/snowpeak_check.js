'use strict';
// The blizzard peak laid out seed by seed (js/field_snowpeak.js), without a browser (about five minutes for 30). In every area:
//   - from the start on foot, no grapple, no jump with the wind: every gate, every chest, every shelf, over every bridge; from each cell
//     that is reached the way leads back;
//   - what is drawn is what stops you: the ground's height against its boxes, the boards of the bridges against theirs;
//   - from places all over it - by rocks, at the edges, on the roofs - eight ways off at a run with jumps in the wind: nobody ends in a rock,
//     under the ground or held fast; who goes over an edge is back on firm ground;
//   - at the edges, standing with the keys let go: the wind moves nobody; a jump on the spot at the edge the wind blows over can be steered back;
//   - the gates: in the north wall, seen from the open ground before them, and from the start: how many of them are.
// The wind itself: how far a jump carries down it, up it, across it; none of it in a field that has none.
// Then the other places (shop, event, shrine, forge, alchemy, the guardian's): made, their gates reached.
//   node tests/snowpeak_check.js [-n 30] [-v] [first seed]     (exit code 0 = all fine)
const { spawnSync } = require('child_process');
const argv = process.argv.slice(2), at = argv.indexOf('-n'), N = at >= 0 ? +argv[at + 1] : 30, VERB = argv.includes('-v'), FIRST = +(argv.find((a, i) => /^\d+$/.test(a) && (at < 0 || i !== at + 1)) || 0);
if (argv[0] !== '--part') {
  const fails = [], sum = { areas: 0, runs: 0, ways: 0, falls: 0, seenAll: 0, gates: 0, lay: {} };
  for (let i = 0; i < N; i += 5) {
    const r = spawnSync(process.execPath, ['--max-old-space-size=1800', __filename, '--part', String(FIRST + i), String(FIRST + Math.min(N, i + 5))], { encoding: 'utf8', maxBuffer: 16 << 20, timeout: 900000 }), m = /^PART (.*)$/m.exec(r.stdout || '');
    if (!m) { fails.push(`seeds from ${FIRST + i}: ended with ${r.status}: ${String(r.stderr || r.stdout).slice(-500)}`); continue; }
    const o = JSON.parse(m[1]); fails.push(...o.fails); sum.areas += o.areas; sum.runs += o.runs; sum.ways += o.ways; for (const k of ['falls', 'seenAll', 'gates']) sum[k] += o[k]; for (const k in o.lay) sum.lay[k] = (sum.lay[k] || 0) + o.lay[k]; if (VERB) for (const s of o.notes) console.log(s);
  }
  console.log(`${sum.areas} areas (${Object.entries(sum.lay).map((e) => e.join(' ')).join(', ')}), ${sum.ways} bridges, ${sum.runs} runs, ${sum.falls} of them over an edge; from the start ${sum.seenAll} of ${sum.gates} gates are seen`);
  console.log(fails.length ? fails.map((f) => 'FAIL ' + f).join('\n') + `\nSNOWPEAK CHECK FAILED (${fails.length})` : 'SNOWPEAK CHECK PASSED'); process.exit(fails.length ? 1 : 0);
}
const S = require('./headless/game.js'), { G, THREE } = S, V3 = THREE.Vector3, P = G.player, DT = 1 / 60, fails = [], notes = [], lay = {}; let areas = 0, runs = 0, ways = 0, falls = 0, seenAll = 0, gates = 0;
const KINDS = ['combat', 'elite', 'defense', 'feast', 'combat', 'cursed'], K = S.K, keys = (...k) => { K.down.clear(); for (const q of k) K.down.add(q); };
const xyz = (w, i) => { const c = i % w.N; return [c % w.Wn - w.xo + 0.5, w.nf[i], ((c / w.Wn) | 0) - w.zo + 0.5]; };
function one(seed) {
  const kind = KINDS[seed % KINDS.length], n = [3, 6, 9][seed % 3], name = `${kind} ${seed}`, bad = (s) => { if (fails.length < 60) fails.push(name + ': ' + s); }, rng = new G.RNG(seed * 31 + 7), t0 = Date.now();
  let w; try { w = S.area(n, kind, 'snowpeak', (seed * 2654435761 + 97) >>> 0); S.enter(w); } catch (e) { bad('threw ' + String(e.stack).split('\n').slice(0, 4).join(' | ')); return; }
  const ms = Date.now() - t0; areas++; lay[w.layout] = (lay[w.layout] || 0) + 1; if (w.field !== 'snowpeak' || !w.spPlan) { bad('laid out as ' + w.field); return; }
  const R = w.reachMask, near = (x, y, z, r, dy) => { for (let a = 0; a < 16; a++) for (const q of [r, r * 0.6]) { const i = w.navIdx(x + Math.cos(a * 0.3927) * q, z + Math.sin(a * 0.3927) * q, y); if (i >= 0 && R[i] && Math.abs(w.nf[i] - y) < dy) return true; } return false; };
  // ---- on foot
  gates += w.exits.length; for (const e of w.exits) { const i = w.navIdx(e.x, 3.5); if (i < 0 || !R[i]) bad(`the gate at ${e.x} is not reached`); else if (!w.leadsOut(i)) bad(`no way back from the gate at ${e.x}`); }
  let ch = 0; for (const it of w.interactables) if (it.type === 'chest') { ch++; if (!near(it.pos.x, it.pos.y - 0.5, it.pos.z, 1.4, 1.6)) bad(`a chest at ${it.pos.x.toFixed(1)}, ${it.pos.z.toFixed(1)} is not reached`); }
  const A = w.spLand, Pn = w.spPlan, W0 = w.wind;
  for (const q of Pn.ledges) if (!near(q.x, A.h(q.x, q.z), q.z, 3.2, 1.5)) bad(`the shelf at ${q.x.toFixed(1)}, ${q.z.toFixed(1)} is not reached`);
  for (const q of Pn.huts) { const i = w.navIdx(q.x + q.rs * 1.2, q.z + 1, q.y + 0.1); if (i < 0 || !R[i]) bad(`the hut at ${q.x.toFixed(1)}, ${q.z.toFixed(1)} is not entered`); }
  if (Pn.bridges.length < 2) bad(`${Pn.bridges.length} bridges`);
  for (const b of Pn.bridges) {
    ways++; const L = b.u1 - b.u0, at = (t, d) => (b.ax === 'x' ? [b.u0 + L * t, b.c + d] : [b.c + d, b.u0 + L * t]), hy = (t) => G.Snowpeak.deck(Math.abs(L), b.h0, b.h1, t); let worst = 0, shut = 0;
    for (let k = 1; k < 30; k++) for (const d of [-0.9, 0, 0.9]) { const t = k / 30, [x, z] = at(t, d), h = hy(t), f = w.floorBelow(x, h + 0.6, z); worst = Math.max(worst, Math.abs(f - h)); if (!w.boxFree(x - 0.35, h + 0.6, z - 0.35, x + 0.35, h + 1.9, z + 0.35)) shut++; }
    const nm = `the bridge along ${b.ax} from ${b.u0.toFixed(1)} to ${b.u1.toFixed(1)} at ${b.c.toFixed(1)}`; if (worst > 0.3) bad(`${nm}: its boxes lie ${worst.toFixed(2)} m off it`); if (shut) bad(`something stands on ${nm}`);
    for (const t of [0.02, 0.5, 0.98]) { const [x, z] = at(t, 0), i = w.navIdx(x, z, hy(t)); if (i < 0 || !R[i] || Math.abs(w.nf[i] - hy(t)) > 0.6) { bad(`${nm} is not walked`); break; } }
  }
  { let off = 0, n1 = 0, top = 0; for (let k = 0; k < 1500; k++) { const x = rng.next() * w.W, z = rng.next() * w.D, h = A.h(x, z); if (h === null || !w.boxFree(x - 0.05, h + 0.4, z - 0.05, x + 0.05, h + 3, z + 0.05)) continue; n1++; const d = Math.abs(w.floorBelow(x, h + 0.35, z) - h); if (d > top) top = d; if (d > 0.3) off++; } if (off > n1 * 0.01) bad(`the ground drawn lies off its boxes at ${off} of ${n1} places (${top.toFixed(2)} m)`); }
  const cells = { floor: [], up: [], edge: [] }; if (!w.nfe) w.navEdges(0, 0, w.Wn - 1, w.Dn - 1); let high = 0, stuckIn = 0, open = 0; const sl = [];
  for (let i = 0; i < R.length; i++) { if (!R[i] || w.nb[i]) continue; const [x, y, z] = xyz(w, i); if (x < 0.4 || z < 0.4 || x > w.W - 0.4 || z > w.D - 0.4) continue; if (y > 2) high++; else open++; if (!w.leadsOut(i) && !(w.spNook && w.spNook.get(i))) { stuckIn++; if (sl.length < 4) sl.push([x, +y.toFixed(1), z].join(' ')); } (!A.whole(x + 1, z) || !A.whole(x - 1, z) || !A.whole(x, z + 1) || !A.whole(x, z - 1) ? cells.up : w.boxFree(x - 1.1, y + 0.6, z - 1.1, x + 1.1, y + 1.6, z + 1.1) ? cells.floor : cells.edge).push(i); }
  if (open + high < 3600) bad(`only ${open + high} m2 are reached`); if (stuckIn) bad(`${stuckIn} reached cells do not lead back: ${sl.join('; ')}`);
  // ---- off at a run, eight ways
  const pick = (L, k) => { const o = []; for (let i = 0; i < k && L.length; i++) o.push(L[Math.floor(rng.next() * L.length)]); return o; };
  for (const i of [...pick(cells.floor, 6), ...pick(cells.edge, 20), ...pick(cells.up, 22)]) {
    const [x, y, z] = xyz(w, i); S.put(x, y, z); if (S.embed(0.05)) continue;
    for (let a = 0; a < 8; a++) {
      S.put(x, y, z); P.yaw = a * Math.PI / 4 + 0.13; keys('forward', 'sprint'); let why = '';
      let gone = false; for (let f = 0; f < 100; f++) { if (f % 34 === 20) K.hit.add('jump'); S.frame(DT); const p = P.pos; if (p.y < w.killY + 1) gone = true; if (gone) break; if (p.z < -0.05 && !w.exits.some((e) => Math.abs(e.x - p.x) < 2.5)) why = 'through the north wall'; if (why) break; }
      // (over an edge: back on the last firm ground, and that is ground)
      if (gone) { falls++; keys(); for (let f = 0; f < 30; f++) S.frame(DT); const p = P.pos; if (!P.grounded || p.y < -2) why = 'not brought back from the drop'; }
      // (beside a face it ran off over, the body is eased out of it: a moment later it is clear)
      runs++; if (!why && S.embed(0.05)) { keys(); for (let f = 0; f < 24; f++) S.frame(DT); if (S.embed(0.05)) why = 'in a rock'; }
      if (!why && a % 3 === 0) { keys('forward', 'sprint'); const q = P.pos.clone(); let far = 0; for (let b = 0; b < 8 && far < 0.5; b++) { P.yaw = b * Math.PI / 4; for (let f = 0; f < 26; f++) { if (f === 3) K.hit.add('jump'); S.frame(DT); far = Math.max(far, Math.hypot(P.pos.x - q.x, P.pos.z - q.z)); } } if (far < 0.5) why = 'held fast'; }
      if (why) bad(`from ${x}, ${y.toFixed(1)}, ${z} by ${a * 45}: ${why} at ${P.pos.x.toFixed(2)}, ${P.pos.y.toFixed(2)}, ${P.pos.z.toFixed(2)}`);
    }
  }
  keys();
  // ---- the wind at an edge: who stands is not moved; a hop on the spot, and the keys bring you back
  for (const i of pick(cells.up, 14)) { const [x, y, z] = xyz(w, i); S.put(x, y, z); if (S.embed(0.05)) continue; keys(); for (let f = 0; f < 20; f++) S.frame(DT); const a = P.pos.clone(); for (let f = 0; f < 90; f++) S.frame(DT); const d = Math.hypot(P.pos.x - a.x, P.pos.z - a.z); if (d > 0.02) bad(`the wind moved one who stood at ${x}, ${z} by ${d.toFixed(2)} m`);
    K.hit.add('jump'); P.yaw = Math.atan2(W0.x, W0.z); S.frame(DT); keys('forward'); let back = true; for (let f = 0; f < 60; f++) { S.frame(DT); if (P.pos.y < -3) back = false; if (P.grounded && f > 8) break; } keys(); let ahead = true; for (let q = 0.5; q < 7; q += 0.5) if (A.h(x - W0.x * q, z - W0.z * q) === null) ahead = false; if (!back && ahead) bad(`a hop at ${x}, ${z}, steered against the wind, went over the edge`); }
  // ---- the gates
  const see = (a, b) => { const d = new V3().subVectors(b, a), L = d.length(); d.normalize(); const h = w.raycast(a, d, L); if (h && h.t <= L - 0.4) blk = `${h.t.toFixed(1)} m off: ` + (h.c ? [h.c.x0, h.c.y0, h.c.z0, h.c.x1, h.c.y1, h.c.z1].map((v) => v.toFixed(1)).join(" ") : Object.keys(h).join()); return !h || h.t > L - 0.4; }; let blk = '';
  for (const e of w.exits) { if (e.z > 1) bad(`a gate not in the north wall: ${e.x}, ${e.z}`); if (see(new V3(w.W / 2, 1.62, w.D - 6), new V3(e.x, 8.3, 1.9)) || see(new V3(w.W / 2, 1.62, w.D - 14), new V3(e.x, 8.3, 1.9))) seenAll++; let n1 = 0; for (const [x, z] of [[w.W / 2, 14], [w.W / 2 - 14, 14], [w.W / 2 + 14, 14], [e.x, 15], [e.x - 6, 12], [e.x + 6, 12]]) if (see(new V3(x, 1.62, z), new V3(e.x, 5.2, 0.9))) n1++; if (n1 < 5) bad(`the gate at ${e.x} is seen from ${n1} of 6 places (${blk})`); }
  // ---- where foes come in
  for (let k = 0; k < 40; k++) { const q = w.randomOpenCell(rng); if (!q) { bad('no cell for a foe'); break; } const x = q.x, z = q.z, y = q.y || 0; if (!w.boxFree(x - 0.4, y + 0.5, z - 0.4, x + 0.4, y + 1.8, z + 0.4)) { bad(`a foe comes in inside something at ${x}, ${y}, ${z}`); break; } }
  notes.push(`${name} ${w.layout}: ${w.W} x ${w.D}, ${w.colliders.length} boxes, ${ch} chests, low ground ${open}, over 2 m ${high}, ${ms} ms`);
}
function others(seed) {
  for (const k of ['shop', 'event', 'shrine', 'forge', 'alchemy', 'boss']) { let w; try { w = S.area(k === 'boss' ? 10 : 7, k, 'snowpeak', seed * 77 + 5); S.enter(w); } catch (e) { fails.push(`${k} ${seed}: threw ` + String(e.stack).split('\n').slice(0, 4).join(' | ')); continue; }
    const R = w.reachMask; if (!w._sp) fails.push(`${k} ${seed}: not of this field`); if (R) for (const e of w.exits) { const i = w.navIdx(e.x, 3.5); if (i < 0 || !R[i]) fails.push(`${k} ${seed}: the gate at ${e.x} is not reached`); } notes.push(`${k} ${seed}: ${w.W} x ${w.D}, ${w.colliders.length} boxes`); }
}
// how far a jump carries at a run, down the wind, up it, across it, in the field and the guardian's place; in another field there is none of it
function windOf() {
  const go = (w, x, y, z, yaw) => { S.put(x, y, z); P.yaw = yaw; keys(); for (let f = 0; f < 20; f++) S.frame(DT); keys('forward', 'sprint'); for (let f = 0; f < 20; f++) S.frame(DT); const a = P.pos.clone(); K.hit.add('jump'); S.frame(DT); let n = 1; while (!P.grounded && n++ < 90) S.frame(DT); keys(); return Math.hypot(P.pos.x - a.x, P.pos.z - a.z); };
  for (const [k, n, x, z, lo, hi] of [['combat', 3, 44, 12, 9.5, 5.4], ['boss', 10, 38, 36, 8.6, 6.8]]) { const w = S.area(n, k, 'snowpeak', 4242); S.enter(w); const d = Math.atan2(-w.wind.x, -w.wind.z), a = go(w, x, 0, z, d), b = go(w, x, 0, z, d + Math.PI), c = go(w, x, 0, z, d + Math.PI / 2); notes.push(`wind, ${k}: a jump ${a.toFixed(2)} m down it, ${b.toFixed(2)} up it, ${c.toFixed(2)} across`); if (!(a > lo && b < hi && b > 3)) fails.push(`the wind of the ${k}: ${a.toFixed(2)} down, ${b.toFixed(2)} up`); }
  const w = S.area(3, 'combat', 'grave', 4242); if (w.wind || w.windAir || w.windWalk) fails.push('wind in the graveyard');
}
for (let s = +argv[1]; s < +argv[2]; s++) one(s);
if (+argv[1] === 0) windOf();
if (+argv[1] % 10 === 0) others(+argv[1]);
console.log('PART ' + JSON.stringify({ fails, notes, lay, areas, runs, ways, falls, seenAll, gates }));
