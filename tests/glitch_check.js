'use strict';
// The broken world, laid out seed by seed (js/field_glitch.js), without a browser. In every area:
//   - on foot, no grapple and none of the plates that come and go: every gate, every chest, every floor; each cell reached leads back;
//   - the boxes lie where the floors are drawn; no floor is missing under a body;
//   - from places all over it eight ways off at a run with jumps: nobody ends in a wall, through one or held fast; who goes over an edge is
//     back on firm ground;
//   - the plates: one of the two sets is always there, over nothing that stands; you on one fall as it goes and are put back on a floor;
//     none comes back round a body, yours or another's; no foe steps out on one; shots stop at one only while it is there; no walker's way leads over one;
//   - the gates: in the north wall, seen from the floor before them, and from the start: how many of them are.
// Then the other places (shop, event, shrine, forge, alchemy, the guardian's): made, their gates reached, the guardian's floor empty.
//   node tests/glitch_check.js [-n 30] [-v] [first seed]     (exit code 0 = all fine)
const { spawnSync } = require('child_process');
const argv = process.argv.slice(2), at = argv.indexOf('-n'), N = at >= 0 ? +argv[at + 1] : 30, VERB = argv.includes('-v'), FIRST = +(argv.find((a, i) => /^\d+$/.test(a) && (at < 0 || i !== at + 1)) || 0);
if (argv[0] !== '--part') {
  const fails = [], sum = { areas: 0, runs: 0, rides: 0, falls: 0, seenAll: 0, gates: 0, lay: {} };
  for (let i = 0; i < N; i += 5) {
    const r = spawnSync(process.execPath, ['--max-old-space-size=1800', __filename, '--part', String(FIRST + i), String(FIRST + Math.min(N, i + 5))], { encoding: 'utf8', maxBuffer: 16 << 20, timeout: 900000 }), m = /^PART (.*)$/m.exec(r.stdout || '');
    if (!m) { fails.push(`seeds from ${FIRST + i}: ended with ${r.status}: ${String(r.stderr || r.stdout).slice(-500)}`); continue; }
    const o = JSON.parse(m[1]); fails.push(...o.fails); for (const k of ['areas', 'runs', 'rides', 'falls', 'seenAll', 'gates']) sum[k] += o[k]; for (const k in o.lay) sum.lay[k] = (sum.lay[k] || 0) + o.lay[k]; if (VERB) for (const s of o.notes) console.log(s);
  }
  console.log(`${sum.areas} areas (${Object.entries(sum.lay).map((e) => e.join(' ')).join(', ')}), ${sum.runs} runs, ${sum.falls} of them over an edge, ${sum.rides} times with a plate; from the start ${sum.seenAll} of ${sum.gates} gates are seen`);
  console.log(fails.length ? fails.map((f) => 'FAIL ' + f).join('\n') + `\nGLITCH CHECK FAILED (${fails.length})` : 'GLITCH CHECK PASSED'); process.exit(fails.length ? 1 : 0);
}
const S = require('./headless/game.js'), { G, THREE } = S, V3 = THREE.Vector3, P = G.player, DT = 1 / 60, fails = [], notes = [], F0 = S.frame, lay = {}; let areas = 0, runs = 0, rides = 0, falls = 0, seenAll = 0, gates = 0;
S.frame = (dt) => { G.FieldGen.tickMovers(G.world, dt); F0(dt); };   // (as the game does)
const KINDS = ['combat', 'elite', 'defense', 'feast', 'combat', 'cursed'], K = S.K, keys = (...k) => { K.down.clear(); for (const q of k) K.down.add(q); };
const xyz = (w, i) => { const c = i % w.N; return [c % w.Wn - w.xo + 0.5, w.nf[i], ((c / w.Wn) | 0) - w.zo + 0.5]; }, T = G.Glitch.T, heal = () => { if (P.hp < P.stats.maxHp * 0.6) P.hp = P.stats.maxHp; };
function one(seed) {
  const kind = KINDS[seed % KINDS.length], n = [3, 6, 9][seed % 3], name = `${kind} ${seed}`, bad = (s) => { if (fails.length < 60) fails.push(name + ': ' + s); }, rng = new G.RNG(seed * 31 + 7), t0 = Date.now();
  G.FieldGen.forceLayout.glitch = seed < 300 ? G.Glitch.LAYOUTS[seed % 3] : undefined;
  let w; try { w = S.area(n, kind, 'glitch', (seed * 2654435761 + 97) >>> 0); S.enter(w); } catch (e) { bad('threw ' + String(e.stack).split('\n').slice(0, 4).join(' | ')); return; }
  const ms = Date.now() - t0; areas++; lay[w.layout] = (lay[w.layout] || 0) + 1; if (w.field !== 'glitch' || !w.glPlan) { bad('laid out as ' + w.field); return; }
  const R = w.reachMask, Pn = w.glPlan, fl = Pn.core, near = (x, y, z, r, dy) => { for (let a = 0; a < 16; a++) for (const q of [r, r * 0.6]) { const i = w.navIdx(x + Math.cos(a * 0.3927) * q, z + Math.sin(a * 0.3927) * q, y); if (i >= 0 && R[i] && Math.abs(w.nf[i] - y) < dy) return true; } return false; };
  // ---- on foot
  gates += w.exits.length; for (const e of w.exits) { const i = w.navIdx(e.x, 3.5); if (i < 0 || !R[i]) bad(`the gate at ${e.x} is not reached`); else if (!w.leadsOut(i)) bad(`no way back from the gate at ${e.x}`); }
  let ch = 0; for (const it of w.interactables) if (it.type === 'chest') { ch++; if (!near(it.pos.x, it.pos.y - 0.5, it.pos.z, 1.4, 1.6)) bad(`a chest at ${it.pos.x.toFixed(1)}, ${it.pos.z.toFixed(1)} is not reached`); }
  for (const f of fl) { let a = 0, b = 0; for (let x = f.x0 + 0.5; x < f.x1; x++) for (let z = f.z0 + 0.5; z < f.z1; z++) { const i = w.navIdx(x, z, f.y); if (i < 0 || w.nb[i] || Math.abs(w.nf[i] - f.y) > 0.3) continue; a++; if (R[i]) b++; } if (!b || b < a * 0.97) bad(`the floor ${f.x0}, ${f.z0} to ${f.x1}, ${f.z1} at ${f.y}: ${b} of ${a} m2 reached`); }
  { let off = 0, n1 = 0; for (let k = 0; k < 1500; k++) { const x = rng.next() * w.W, z = rng.next() * w.D, h = T.floorAt(Pn.fl, x, z); if (h === null || !w.boxFree(x - 0.05, h + 0.4, z - 0.05, x + 0.05, h + 1.5, z + 0.05)) continue; n1++; if (Math.abs(w.floorBelow(x, h + 0.35, z) - h) > 0.3) off++; } if (off > n1 * 0.01) bad(`${off} of ${n1} places: the floor drawn is not the one that is felt`); }
  const cells = { floor: [], up: [], edge: [] }; let high = 0, stuckIn = 0, open = 0; const sl = [];
  for (let i = 0; i < R.length; i++) { if (!R[i] || w.nb[i]) continue; const [x, y, z] = xyz(w, i); if (x < 0.4 || z < 0.4 || x > w.W - 0.4 || z > w.D - 0.4) continue; if (y > 1) high++; else open++; if (!w.leadsOut(i)) { stuckIn++; if (sl.length < 4) sl.push([x, +y.toFixed(1), z].join(' ')); } (y > 0.3 ? cells.up : T.firm(fl, x, z, y, 1.2) ? cells.floor : cells.edge).push(i); }
  if (open + high < 3600) bad(`only ${open + high} m2 are reached`); if (stuckIn) bad(`${stuckIn} reached cells do not lead back: ${sl.join('; ')}`);
  // ---- off at a run, eight ways
  const pick = (L, k) => { const o = []; for (let i = 0; i < k && L.length; i++) o.push(L[Math.floor(rng.next() * L.length)]); return o; };
  for (const i of [...pick(cells.floor, 14), ...pick(cells.edge, 14), ...pick(cells.up, 14)]) {
    const [x, y, z] = xyz(w, i); S.put(x, y, z); if (S.embed(0.05)) continue;
    for (let a = 0; a < 8; a++) {
      S.put(x, y, z); P.yaw = a * Math.PI / 4 + 0.13; keys('forward', 'sprint'); let why = '', gone = false;
      for (let f = 0; f < 100 || (P.pos.y < -0.5 && f < 260); f++) { if (f % 34 === 20) K.hit.add('jump'); S.frame(DT); heal(); const p = P.pos; if (p.y < w.killY + 1) { gone = true; break; } if ((p.z < -0.05 || p.z > w.D + 0.05) && !w.exits.some((e) => Math.abs(e.x - p.x) < 2.5) && Math.abs(p.x - w.W / 2) > 4.7 && p.y > -1) { why = 'through an end wall'; break; } }
      if (gone) { falls++; keys(); for (let f = 0; f < 110; f++) S.frame(DT); const p = P.pos; heal(); if (!P.grounded || p.y < -1) why = 'not brought back from the drop'; else if (T.floorAt(Pn.fl, p.x, p.z, p.y + 0.3) === null) why = 'brought back onto a plate'; }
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
  notes.push(`${name} ${w.layout}: ${w.W} x ${w.D}, ${w.colliders.length} boxes, ${ch} chests, low ground ${open}, raised ${high}, ${w.movers.length} plates, ${ms} ms`);
}
// the plates that go out and come back
function moves(w, rng, bad) {
  const Pn = w.glPlan, fl = Pn.core, C = G.Glitch.CLOCK, tick = (dt) => G.FieldGen.tickMovers(w, dt), set = (t) => { for (const m of w.movers) m.t = t + m.g * C.period / 2; tick(1e-6); };
  if (w.movers.length < 4) bad(`only ${w.movers.length} plates`); if (w.movers.length > 9) bad(`${w.movers.length} plates`);
  // (the clock: one of the two sets is always there; 2 s of warning at the least)
  for (let t = 0; t < 12; t += 0.05) { set(t); const a = [0, 1].map((g) => w.movers.filter((m) => m.g === g)); for (const g of a) if (g.some((m) => m.col.alive !== g[0].col.alive)) { bad('a set of plates is not of one mind'); break; } if (a[0].length && a[1].length && !a[0][0].col.alive && !a[1][0].col.alive) { bad(`no plate at all at ${t.toFixed(2)}`); break; } }
  for (const m of w.movers) {
    const c = m.col, x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2; if (!c.navIgnore) bad('a plate foes walk on'); const on = -m.g * C.period / 2, i = w.navIdx(x, z, c.y1); if (i >= 0 && Math.abs(w.nf[i] - c.y1) < 0.2) bad('a plate lies on the walkers\' grid');
    set(on + 1); const h = w.query(c.x0 + 0.01, c.y0, c.z0 + 0.01, c.x1 - 0.01, c.y1 + 2.2, c.z1 - 0.01).find((q) => q !== c && !q.ghost && q.y1 > c.y0 + 0.01); if (h) bad(`something stands in a plate: ${[h.x0, h.y0, h.z0, h.x1, h.y1, h.z1].map((v) => v.toFixed(1)).join(' ')}`);
    if (!Pn.pads.some((q) => q !== m && Math.abs(q.y - m.y) < 1.01 && q.x0 < m.x1 + 0.1 && q.x1 > m.x0 - 0.1 && q.z0 < m.z1 + 0.1 && q.z1 > m.z0 - 0.1 && !(q.x0 === m.x0 && q.z0 === m.z0)) && !fl.some((f) => Math.abs(f.y - m.y) < 1.1 && f.x0 < m.x1 + 0.1 && f.x1 > m.x0 - 0.1 && f.z0 < m.z1 + 0.1 && f.z1 > m.z0 - 0.1)) bad('a plate beside nothing');
    // whoever walks stops short of it, even while it is there and you stand on it
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const hx = (c.x1 - c.x0) / 2, hz = (c.z1 - c.z0) / 2, px = x + dx * (hx + 0.5), pz = z + dz * (hz + 0.5), h = T.floorAt(fl, px, pz, c.y1 + 0.3); if (h === null || Math.abs(h - c.y1) > 0.3) continue; if (w.edgeSafe({ x: px, y: h, z: pz }, px - dx, pz - dz, false)) bad('a walker would step out on a plate'); }
    // you on it: held while it is there, warned, dropped, put back on a floor that stays
    S.put(x, c.y1, z); S.frame(DT); if (S.embed(0.05)) bad('a plate is not free to stand on'); set(on + 1); S.put(x, c.y1, z); keys(); rides++; let fell = -1, why = ''; for (let f = 0; f < 60 * 14; f++) { S.frame(DT); heal(); const p = P.pos; if (fell < 0 && p.y < c.y1 - 0.3) fell = C.phase(m.t); if (S.embed(0.06)) { why = 'held inside something'; break; } } if (why) bad(`you on a plate: ${why}`); if (!(fell > C.on - 0.05 && fell < C.on + 0.5)) bad(`you fall from a plate at ${fell.toFixed(2)} of its round`); { const p = P.pos, h2 = T.floorAt(fl, p.x, p.z, p.y + 0.3); if (!P.grounded || h2 === null || Math.abs(h2 - p.y) > 0.5 && !w.query(p.x - 0.3, p.y - 0.2, p.z - 0.3, p.x + 0.3, p.y + 0.1, p.z + 0.3).some((q) => q !== c)) bad(`after the fall from a plate you are at ${p.toArray().map((v) => v.toFixed(1))}`); }
    // it comes back where you are: at any height, still or in the air
    for (let k = 0; k < 14; k++) { set(on + C.period - 0.06); const a = rng.next(), b = rng.next(), y = [c.y1 - 0.2, c.y1 - 0.6, c.y1 - 1.0, c.y1 - 1.5, c.y0 - 1.2, c.y1 + 0.05, c.y1 - 0.85][k % 7]; S.put(c.x0 - 0.2 + (c.x1 - c.x0 + 0.4) * a, y, c.z0 - 0.2 + (c.z1 - c.z0 + 0.4) * b); if (S.embed(0.05)) continue; rides++; let held = 0; for (let f = 0; f < 90; f++) { S.frame(DT); heal(); if (S.embed(0.06)) { if (++held > 4) { bad(`a plate comes back round you (feet ${(y - c.y1).toFixed(2)} of its top)`); break; } } else held = 0; } }
    // and where somebody else is
    for (let k = 0; k < 40; k++) { const r = [0.4, 0.6, 1.2][k % 3], hh = [1.8, 2.4, 3][k % 3], p = new V3(rng.range(c.x0 - r, c.x1 + r), rng.range(c.y0 - hh, c.y1), rng.range(c.z0 - r, c.z1 + r)); rides++; c.alive = true; G.Glitch.make(w, c, p, r, hh, k % 4 === 0); if (p.x + r > c.x0 + 1e-4 && p.x - r < c.x1 - 1e-4 && p.z + r > c.z0 + 1e-4 && p.z - r < c.z1 - 1e-4 && p.y < c.y1 - 2e-3 && p.y + hh > c.y0 + 2e-3) { bad('a body is left inside a plate'); break; } }
    // shots: stopped by it while it is there, through it when not
    { const o = new V3(x, c.y1 + 1.5, z), d = new V3(0, -1, 0); set(on + 1); const a = w.raycast(o, d, 2); set(on + C.on + 1); const b = w.raycast(o, d, 2); if (!a || a.col !== c && Math.abs(a.t - 1.5) > 0.02) bad('a shot goes through a plate that is there'); if (b && Math.abs(b.t - 1.5) < 0.02) bad('a shot stops at a plate that is gone'); }
    if (w.unsafeGround && !fl.some((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1)) { S.put(x, c.y1, z); if (!w.unsafeGround(x, z)) bad('a plate counts as safe ground'); }
  }
  // things dropped on one: they lie on it, fall with it, and end at rest on a floor that stays
  const IP = G.ItemPhys, O = () => new S.THREE.Object3D(), L0 = G.Inv.ground;
  for (const m of w.movers) {
    const c = m.col, v = (x, y, z) => new V3(x, y, z), gr = { look: O(), g: O(), ring: O(), pos: v(0, 0, 0), id: 1 }; set(4 - m.g * C.period / 2); rides++;
    S.put((fl[0].x0 + fl[0].x1) / 2, fl[0].y, (fl[0].z0 + fl[0].z1) / 2); G.Inv.ground = []; IP.put(gr, { half: v(0.3, 0.05, 0.1), mass: 3, mat: 'metal' }, v((c.x0 + c.x1) / 2 + 0.8, c.y1 + 0.3, (c.z0 + c.z1) / 2 + 0.6), {}); G.Inv.ground.push(gr);
    let lay = false; const b = gr.b; for (let f = 0; f < 60 * 11; f++) { tick(1 / 60); IP.update(1 / 60); if (f === 150) lay = !b.awake && b.sup && b.sup.some((q) => q.c === c); }
    const h = T.floorAt(fl, b.x, b.z, b.y + 0.3); if (!lay) bad('a thing does not lie on a plate'); if (b.awake || h === null || Math.abs(b.y - b.ey - h) > 0.12) bad(`a thing dropped on a plate ends at ${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${b.z.toFixed(1)}${b.awake ? ', still moving' : ''}`);
  }
  G.Inv.ground = L0;
  // machines
  const E = G.Engineer, m0 = w.movers[0]; void E; if (m0 && !m0.col.blink) bad('a machine could be set down on a plate');
}
function others(seed) {
  for (const k of ['shop', 'event', 'shrine', 'forge', 'alchemy', 'boss']) { let w; try { w = S.area(k === 'boss' ? 10 : 7, k, 'glitch', seed * 77 + 5); S.enter(w); } catch (e) { fails.push(`${k} ${seed}: threw ` + String(e.stack).split('\n').slice(0, 4).join(' | ')); continue; }
    const R = w.reachMask; if (!w._gl) fails.push(`${k} ${seed}: not of this field`); if (R) for (const e of w.exits) { const i = w.navIdx(e.x, 3.5); if (i < 0 || !R[i]) fails.push(`${k} ${seed}: the gate at ${e.x} is not reached`); } if (k === 'boss' && !w.boxFree(38 - 15, 0.1, 36 - 15, 38 + 15, 11, 36 + 15)) fails.push(`boss ${seed}: something stands in the middle`); notes.push(`${k} ${seed}: ${w.W} x ${w.D}, ${w.colliders.length} boxes`); }
}
for (let s = +argv[1]; s < +argv[2]; s++) one(s);
if (+argv[1] % 10 === 0) others(+argv[1]);
console.log('PART ' + JSON.stringify({ fails, notes, lay, areas, runs, rides, falls, seenAll, gates }));
