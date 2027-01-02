'use strict';
// The glowing wood laid out seed by seed (js/field_shroom.js), without a browser (about three minutes for 30). In every area:
//   - from the start on foot, never on a cap: every gate, every chest, the top of every shelf of rock; each cell that is reached leads back;
//   - what is drawn of a cap is what stops you: its face against the boxes under it, all over it;
//   - every cap throws up whoever comes down on it, by the same height, crouched and sliding too; nobody is pressed into the roof or another cap,
//     and who goes on over it (turning where a wall is) is off it and on the ground before long;
//   - from places all over it eight ways off at a run with jumps: nobody ends in a stem, under the ground, out of the cave or held fast;
//   - the gates: in the north wall, and from the open ground before them the lamps over each are seen with nothing between.
// Then the other places (shop, event, shrine, forge, alchemy, the guardian's): made, their gates reached.
//   node tests/shroom_check.js [-n 30] [-v] [first seed]     (exit code 0 = all fine)
const { spawnSync } = require('child_process');
const argv = process.argv.slice(2), at = argv.indexOf('-n'), N = at >= 0 ? +argv[at + 1] : 30, VERB = argv.includes('-v'), FIRST = +(argv.find((a, i) => /^\d+$/.test(a) && (at < 0 || i !== at + 1)) || 0);
if (argv[0] !== '--part') {
  const fails = [], sum = { areas: 0, runs: 0, ways: 0, lay: {} };
  for (let i = 0; i < N; i += 5) {
    const r = spawnSync(process.execPath, ['--max-old-space-size=1800', __filename, '--part', String(FIRST + i), String(FIRST + Math.min(N, i + 5))], { encoding: 'utf8', maxBuffer: 16 << 20, timeout: 400000 }), m = /^PART (.*)$/m.exec(r.stdout || '');
    if (!m) { fails.push(`seeds from ${FIRST + i}: ended with ${r.status}: ${String(r.stderr || r.stdout).slice(-500)}`); continue; }
    const o = JSON.parse(m[1]); fails.push(...o.fails); sum.areas += o.areas; sum.runs += o.runs; sum.ways += o.ways; for (const k in o.lay) sum.lay[k] = (sum.lay[k] || 0) + o.lay[k]; if (VERB) for (const s of o.notes) console.log(s);
  }
  console.log(`${sum.areas} areas (${Object.entries(sum.lay).map((e) => e.join(' ')).join(', ')}), ${sum.ways} caps tried, ${sum.runs} runs`);
  console.log(fails.length ? fails.map((f) => 'FAIL ' + f).join('\n') + `\nSHROOM CHECK FAILED (${fails.length})` : 'SHROOM CHECK PASSED'); process.exit(fails.length ? 1 : 0);
}
let top = 0, perch = 0;
const S = require('./headless/game.js'), { G, THREE } = S, V3 = THREE.Vector3, P = G.player, DT = 1 / 60, fails = [], notes = [], lay = {}; let areas = 0, runs = 0, ways = 0;
const KINDS = ['combat', 'elite', 'defense', 'feast', 'combat', 'cursed'], K = S.K, keys = (...k) => { K.down.clear(); for (const q of k) K.down.add(q); };
const xyz = (w, i) => { const c = i % w.N; return [c % w.Wn - w.xo + 0.5, w.nf[i], ((c / w.Wn) | 0) - w.zo + 0.5]; };
function one(seed) {
  const kind = KINDS[seed % KINDS.length], n = [3, 6, 9][seed % 3], name = `${kind} ${seed}`, bad = (s) => { if (fails.length < 60) fails.push(name + ': ' + s); }, rng = new G.RNG(seed * 31 + 7), t0 = Date.now();
  let w; try { w = S.area(n, kind, 'shroom', (seed * 2654435761 + 97) >>> 0); S.enter(w); } catch (e) { bad('threw ' + String(e.stack).split('\n').slice(0, 4).join(' | ')); return; }
  const ms = Date.now() - t0; areas++; lay[w.layout] = (lay[w.layout] || 0) + 1; if (w.field !== 'shroom' || !w.srCaps) { bad('laid out as ' + w.field); return; }
  const R = w.reachMask, near = (x, y, z, r, dy) => { for (let a = 0; a < 16; a++) for (const q of [r, r * 0.6]) { const i = w.navIdx(x + Math.cos(a * 0.3927) * q, z + Math.sin(a * 0.3927) * q, y); if (i >= 0 && R[i] && Math.abs(w.nf[i] - y) < dy) return true; } return false; };
  // ---- on foot
  for (const e of w.exits) { const i = w.navIdx(e.x, 3.5); if (i < 0 || !R[i]) bad(`the gate at ${e.x} is not reached`); else if (!w.leadsOut(i)) bad(`no way back from the gate at ${e.x}`); }
  let ch = 0; for (const it of w.interactables) if (it.type === 'chest') { ch++; if (!near(it.pos.x, it.pos.y - 0.5, it.pos.z, 1.4, 1.6)) bad(`a chest at ${it.pos.x.toFixed(1)}, ${it.pos.z.toFixed(1)} is not reached`); }
  for (const q of w.srMesas) if (!near(q.x - q.dx * 2, q.y, q.z, 1, 0.3)) bad(`the shelf of rock at ${q.x.toFixed(1)}, ${q.z.toFixed(1)} is not reached`);
  const cells = { floor: [], up: [], edge: [] }; let high = 0, stuckIn = 0, open = 0; const sl = [];
  for (let i = 0; i < R.length; i++) { if (!R[i] || w.nb[i]) continue; const [x, y, z] = xyz(w, i); if (x < 0.4 || z < 0.4 || x > w.W - 0.4 || z > w.D - 0.4) continue; if (y > 3.5) high++; else if (y < 0.5) open++; if (!w.leadsOut(i)) { stuckIn++; if (sl.length < 4) sl.push([x, +y.toFixed(1), z].join(' ')); } (y > 0.6 ? cells.up : w.boxFree(x - 1.1, y + 0.5, z - 1.1, x + 1.1, y + 1.6, z + 1.1) ? cells.floor : cells.edge).push(i); }
  if (stuckIn) bad(`${stuckIn} reached cells do not lead back: ${sl.join('; ')}`);
  // ---- the caps
  const C = w.srCaps, SR = G.Shroom;
  for (const c of C) {
    ways++; if (c.kind === 'fallen') continue; let off = 0, worst = 0; const sm = c.kind === 'small';
    for (let i = 0; i < 60; i++) { const a = i * 2.4, q = c.R * 0.9 * Math.sqrt((i + 0.5) / 60), x = c.x + Math.cos(a) * q, z = c.z + Math.sin(a) * q, h = SR.capY(c, x, z); if (x < 0.3 || z < 0.3 || x > w.W - 0.3 || z > w.D - 0.3) continue; const f = w.floorBelow(x, c.top + 0.3, z); const d = f - h; if (Math.abs(d) > (sm ? 0.3 : 0.55)) off++; if (Math.abs(d) > Math.abs(worst)) worst = d; }
    if (off > 6) bad(`a ${c.kind} cap at ${c.x.toFixed(1)}, ${c.z.toFixed(1)}: its boxes lie off its face at ${off} places (${worst.toFixed(2)} m)`);
  }
  const fall = (c, x, z, how) => {
    S.put(x, c.top + 1.2, z); P.grounded = false; if (how === 'crouch') keys('crouch'); else if (how === 'run') { keys('forward', 'sprint'); P.yaw = c.kind === 'shelf' ? Math.atan2(-(w.W / 2 - x), -(w.D / 2 - z)) : Math.atan2(-(x - c.x), -(z - c.z)); P.vel.set(Math.sin(P.yaw) * -7, 0, Math.cos(P.yaw) * -7); } else keys(); let up = -1e9, n = 0, was = false, y0 = 0, on = 0, stuck = 0;
    for (let f = 0; f < 900; f++) { const y1 = P.pos.y, v1 = P.vel.y; S.frame(DT); if (P.vel.y > 12 && v1 < 1) { n++; if (how === 'run' && n % 3 === 0) P.yaw += 1.6; y0 = P.pos.y; was = true; up = y0; } if (was) up = Math.max(up, P.pos.y); if (S.embed(0.06)) stuck++; if (P.pos.y > w.srTop - 1.6) return { n, up: up - y0, bad: 'in the roof' }; if (P.grounded && Math.abs(P.pos.y - y1) < 1e-3) { if (++on > 12) break; } else on = 0; }
    keys(); return { n, up: up - y0, stuck, done: on > 12 };
  };
  const all = C.filter((c) => c.kind !== 'shelf' || c.x > 0); for (const c of all) for (let k = 0; k < 3; k++) {
    const a = rng.next() * 6.283, q = c.R * [0.05, 0.5, 0.8][k], x = c.x + Math.cos(a) * q, z = c.z + Math.sin(a) * q; if (x < 2 || z < 1 || x > w.W - 2 || z > w.D - 2) continue; S.put(x, c.top + 1.2, z); if (S.embed(0.05)) continue; runs++; const r = fall(c, x, z, ['stand', 'crouch', 'run'][k]), at = `a ${c.kind} cap at ${c.x.toFixed(1)}, ${c.z.toFixed(1)} (${['stand', 'crouch', 'run'][k]})`;
    if (k < 2 && c.kind !== 'fallen' && !r.n && Math.hypot(P.pos.x - x, P.pos.z - z) < 2) bad(`${at} throws nobody up`); if (r.bad || r.stuck > 3) bad(`${at}: ${r.bad || 'pressed into something'} at ${P.pos.x.toFixed(1)}, ${P.pos.y.toFixed(1)}, ${P.pos.z.toFixed(1)}`); else if (!r.done && (k === 2 || r.n < 5)) bad(`${at}: thrown ${r.n} times and never down, left at ${P.pos.x.toFixed(2)}, ${P.pos.y.toFixed(2)}, ${P.pos.z.toFixed(2)} at ${P.vel.y.toFixed(2)} (${P.grounded ? 'on' : 'off'} the ground)`);
    top = Math.max(top, r.n); const i = w.navIdx(P.pos.x, P.pos.z, P.pos.y); if (r.done && (i < 0 || !R[i])) perch++;
  }
  // ---- off at a run, eight ways
  const pick = (L, k) => { const o = []; for (let i = 0; i < k && L.length; i++) o.push(L[Math.floor(rng.next() * L.length)]); return o; };
  for (const i of [...pick(cells.floor, 6), ...pick(cells.edge, 20), ...pick(cells.up, 22)]) {
    const [x, y, z] = xyz(w, i); S.put(x, y, z); if (S.embed(0.05)) continue;
    for (let a = 0; a < 8; a++) {
      S.put(x, y, z); P.yaw = a * Math.PI / 4 + 0.13; keys('forward', 'sprint'); let why = '';
      for (let f = 0; f < 100; f++) { if (f % 34 === 20) K.hit.add('jump'); S.frame(DT); const p = P.pos; if (p.y < -0.4) why = 'under the ground'; else if (p.x < -0.05 || p.x > w.W + 0.05 || p.z > w.D + 0.05 || (p.z < -0.05 && !w.exits.some((e) => Math.abs(e.x - p.x) < 2.5))) why = 'out of the wood'; if (why) break; }
      runs++; if (!why && S.embed(0.05)) why = 'in a trunk';
      if (!why && a % 3 === 0) { const q = P.pos.clone(); let far = 0; for (let b = 0; b < 8 && far < 0.5; b++) { P.yaw = b * Math.PI / 4; for (let f = 0; f < 26; f++) { if (f === 3) K.hit.add('jump'); S.frame(DT); far = Math.max(far, Math.hypot(P.pos.x - q.x, P.pos.z - q.z)); } } if (far < 0.5) why = 'held fast'; }
      if (why) bad(`from ${x}, ${y.toFixed(1)}, ${z} by ${a * 45}: ${why} at ${P.pos.x.toFixed(2)}, ${P.pos.y.toFixed(2)}, ${P.pos.z.toFixed(2)}`);
    }
  }
  keys();
  // ---- the gates
  const see = (a, b) => { const d = new V3().subVectors(b, a), L = d.length(); d.normalize(); const h = w.raycast(a, d, L); if (h && h.t <= L - 0.4) blk = `${h.t.toFixed(1)} m off: ` + (h.c ? [h.c.x0, h.c.y0, h.c.z0, h.c.x1, h.c.y1, h.c.z1].map((v) => v.toFixed(1)).join(" ") : Object.keys(h).join()); return !h || h.t > L - 0.4; }; let blk = '';
  for (const e of w.exits) { if (e.z > 1) bad(`a gate not in the north wall: ${e.x}, ${e.z}`); let n1 = 0; for (const [x, z] of [[w.W / 2, 14], [w.W / 2 - 14, 14], [w.W / 2 + 14, 14], [e.x, 15], [e.x - 6, 12], [e.x + 6, 12]]) if (see(new V3(x, 1.62, z), new V3(e.x, 5.2, 0.9))) n1++; if (n1 < 6) bad(`the gate at ${e.x} is seen from ${n1} of 6 places (${blk})`); }
  // ---- where foes come in
  for (let k = 0; k < 40; k++) { const q = w.randomOpenCell(rng); if (!q) { bad('no cell for a foe'); break; } const x = q.x, z = q.z, y = q.y || 0; if (!w.boxFree(x - 0.4, y + 0.5, z - 0.4, x + 0.4, y + 1.8, z + 0.4)) { bad(`a foe comes in inside something at ${x}, ${y}, ${z}`); break; } }
  notes.push(`${name} ${w.layout}: ${w.W} x ${w.D}, ${w.colliders.length} boxes, ${ch} chests, open floor ${open}, the caps threw one up ${top} times at most, ${perch} came down where no foe walks, ${ms} ms`);
}
function others(seed) {
  for (const k of ['shop', 'event', 'shrine', 'forge', 'alchemy', 'boss']) { let w; try { w = S.area(k === 'boss' ? 10 : 7, k, 'shroom', seed * 77 + 5); S.enter(w); } catch (e) { fails.push(`${k} ${seed}: threw ` + String(e.stack).split('\n').slice(0, 4).join(' | ')); continue; }
    const R = w.reachMask; if (!w._sr) fails.push(`${k} ${seed}: not of this field`); if (R) for (const e of w.exits) { const i = w.navIdx(e.x, 3.5); if (i < 0 || !R[i]) fails.push(`${k} ${seed}: the gate at ${e.x} is not reached`); } notes.push(`${k} ${seed}: ${w.W} x ${w.D}, ${w.colliders.length} boxes`); }
}
for (let s = +argv[1]; s < +argv[2]; s++) one(s);
if (+argv[1] % 10 === 0) others(+argv[1]);
console.log('PART ' + JSON.stringify({ fails, notes, lay, areas, runs, ways }));
