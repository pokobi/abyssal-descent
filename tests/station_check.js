'use strict';
// The station (js/field_station.js) as it is laid out and as it is walked, with no browser (about four minutes). In every one:
//   A  a body set down on open floor and sent the eight ways, jumping (it jumps far and high here), is never inside something, never out of the
//      rooms, never through a floor or a ceiling, and is not held where it stands;
//   B  its weight is what the field says: a jump goes higher than elsewhere, and a head that meets the ceiling comes down again;
//   C  the gates, the chests and the galleries are walked to; the floor hangs together; the rooms are each open to the rest;
//   D  a gate is seen from the hall before it: nothing stands before its mouth, its sign hangs clear, and all three signs are in sight from the
//      middle of the hall;
//   the same dice give the same station; the shop, the rooms and the guardian's hall are closed all round as well
//   node tests/station_check.js [-n 30] [-s 1]     -n: how many     -s: the first     (exit code 0 = all fine)
const { execFile } = require('child_process');
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i < 0 ? d : +argv.splice(i, 2)[1]; };
if (argv[0] !== '--part') {
  const N = opt('-n', 30), S0 = opt('-s', 1), parts = [], fails = [], st = {}; let on = 0;
  for (let i = 0; i < N; i += 5) parts.push([S0 + i, Math.min(5, N - i)]);
  const next = () => {
    const l = parts.shift();
    if (!l) { if (on) return; for (const k in st) { const a = st[k]; console.log(`  ${k}: ${Math.min(...a).toFixed(2)} .. ${(a.reduce((p, q) => p + q, 0) / a.length).toFixed(2)} .. ${Math.max(...a).toFixed(2)}`); } console.log(fails.length ? fails.slice(0, 60).map((f) => 'FAIL ' + f).join('\n') + `\nSTATION CHECK FAILED (${fails.length})` : 'STATION CHECK OK'); process.exit(fails.length ? 1 : 0); }
    on++; execFile(process.execPath, ['--max-old-space-size=1800', __filename, '--part', JSON.stringify(l)], { maxBuffer: 32 << 20, timeout: 600000 }, (e, out, err) => {
      on--; const m = /^PART (.*)$/m.exec(out || ''); if (!m) fails.push(`${l}: the process ended (${e && e.code}): ${String(err || out).slice(-500)}`); else { const o = JSON.parse(m[1]); fails.push(...o.fails); for (const k in o.st) (st[k] = st[k] || []).push(...o.st[k]); } next();
    });
  };
  next(); next(); return;
}
const S = require('./headless/game.js'), { G, P } = S, fails = [], st = {}, stat = (k, v) => (st[k] = st[k] || []).push(v), V = (x, y, z) => new S.THREE.Vector3(x, y, z);
const [s0, n0] = JSON.parse(argv[1]), hash = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; };
// where a body may be: the rooms, the ways between them, the gates' passages, the lift's chamber
const zones = (w) => { const P0 = w._stP, L = P0.rooms.map((r) => [r.x0, r.z0, r.x1, r.z1, r.h]); for (const q of P0.doors) L.push(q.ax === 'z' ? [q.at - 1.1, q.u0, q.at + 1.1, q.u1, 30] : [q.u0, q.at - 1.1, q.u1, q.at + 1.1, 30]); for (const b of P0.block) L.push([b[0], b[1] - 1, b[2], b[3] + 1.5, 9]); return L; };
const inZ = (L, p) => L.some((r) => p.x > r[0] - 0.02 && p.x < r[2] + 0.02 && p.z > r[1] - 0.02 && p.z < r[3] + 0.02 && p.y > -0.12 && p.y < r[4]);
function bodies(w, name, L, n, seed) {
  const rng = new G.RNG(seed + 5); let held = 0, tries = 0, top = 0; S.enter(w);
  const K = S.K.down;
  for (let i = 0; i < n; i++) {
    let c = w.randomOpenCell(rng); if (!c) { fails.push(name + ': no open floor'); return; } if (/^(shop|forge|alchemy|shrine|event)/.test(name)) for (let k = 0; k < 12; k++) { S.put(c.x, c.y || 0, c.z); if (!S.embed()) break; c = w.randomOpenCell(rng) || c; }   // (a merchant's low step may reach a hand into an open square: every field's stalls)
    let far = 0; for (let d = 0; d < 8; d++) {
      S.put(c.x, c.y || 0, c.z); P.yaw = d * Math.PI / 4; if (S.embed()) { fails.push(`${name}: starts in something at ${c.x.toFixed(1)},${c.z.toFixed(1)}`); break; }
      const bar = (why) => { fails.push(`${name}: ${why} at ${P.pos.x.toFixed(2)},${P.pos.y.toFixed(2)},${P.pos.z.toFixed(2)} from ${c.x.toFixed(1)},${(c.y || 0).toFixed(1)},${c.z.toFixed(1)} way ${d}`); };
      let ok = true; for (let f = 0; f < 130 && ok; f++) { K.clear(); K.add('forward'); K.add('sprint'); if (d & 1 || f > 60) { K.add('jump'); if (f % 26 === 0) S.K.hit.add('jump'); } S.frame(1 / 60); top = Math.max(top, P.pos.y); if (!P.mantle && !P.climb && S.embed(0.05)) { bar('inside something'); ok = false; } else if (!inZ(L, P.pos)) { bar('out of the rooms'); ok = false; } }
      tries++; far = Math.max(far, Math.hypot(P.pos.x - c.x, P.pos.z - c.z)); K.clear();
    }
    if (far < 2) { held++; fails.push(`${name}: held at ${c.x.toFixed(1)},${(c.y || 0).toFixed(1)},${c.z.toFixed(1)} (${far.toFixed(2)} m in two seconds)`); }
  }
  stat('highest', top); return tries;
}
for (let i = s0; i < s0 + n0; i++) {
  const seed = Math.imul(i, 2654435761) >>> 0, kind = ['combat', 'elite', 'defense', 'cursed', 'combat', 'feast'][i % 6], area = [10, 12, 14, 19][i % 4], name = `${kind} ${area} ${seed}`;
  let w; const t0 = Date.now(); try { w = S.gen('station', area, seed, { kind }); } catch (e) { fails.push(name + ': threw ' + String(e.stack).split('\n').slice(0, 3).join(' | ')); continue; }
  stat('ms', Date.now() - t0); stat('boxes', w.colliders.length); const P0 = w._stP, nm = `${name} ${w.stLayout}`;
  const sig = (q) => hash(q.colliders.map((c) => [c.x0, c.y0, c.z0, c.x1, c.y1, c.z1].map((v) => (+v).toFixed(3)).join()).join(';')); const a = sig(w); if (i % 5 === 0) { const w2 = S.gen('station', area, seed, { kind }); if (sig(w2) !== a) fails.push(nm + ': the same seed gave another station'); G.world = w; S.setup('station', area, seed, kind); }
  // C
  const M = w.reachMask, W = w.W, D = w.D; if (!M) { fails.push(nm + ': no reach'); continue; } let open = 0, got = 0, up = 0; const NN = w.N; for (let k = 0; k < NN; k++) if (!w.nb[k] && Math.abs(w.nf[k]) < 0.3) { const x = k % w.Wn + (w.xo || 0), z = Math.floor(k / w.Wn) + (w.zo || 0); if (!P0.rooms.some((r) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1)) continue; open++; if (M[k]) got++; } for (let k = 0; k < M.length; k++) if (M[k] && w.nf[k] > 5 && w.nf[k] < 5.4) up++;
  stat('floor', open); stat('walked', got / open); if (got < open * 0.97) fails.push(`${nm}: ${open - got} of ${open} metres of floor cut off`); if (['hub', 'spine'].includes(w.stLayout) && up < 20) fails.push(`${nm}: no gallery walked to (${up})`);
  for (const r of P0.rooms) { let n = 0; for (let z = r.z0 + 1; z < r.z1 - 1; z++) for (let x = r.x0 + 1; x < r.x1 - 1; x++) { const k = (z - (w.zo || 0)) * w.Wn + x - (w.xo || 0); if (M[k]) n++; } if (n < (r.x1 - r.x0 - 2) * (r.z1 - r.z0 - 2) * 0.35) fails.push(`${nm}: the ${r.kind} has ${n} metres to walk on`); }
  const CH = (w.interactables || []).filter((q) => q.type === 'chest'); stat('chests', CH.length); for (const c of CH) { const p = c.pos || c; let ok = false; for (let k = 0; k < M.length && !ok; k++) if (M[k]) { const q = k % NN, x = q % w.Wn + (w.xo || 0) + 0.5, z = Math.floor(q / w.Wn) + (w.zo || 0) + 0.5; if (Math.hypot(x - p.x, z - p.z) < 2.2 && Math.abs(w.nf[k] - p.y) < 1.2) ok = true; } if (!ok) fails.push(`${nm}: a chest at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)} not walked to`); }
  // D
  for (const e of w.exits) {
    if (!w.boxFree(e.x - 2.4, 0.1, 0.2, e.x + 2.4, 4.6, 7)) fails.push(`${nm}: something stands before the gate at ${e.x}`);
    let s = null; try { s = G.Areas.signPlace(w, e); } catch (x) { fails.push(`${nm}: the sign threw ${x.message}`); } if (s) { stat('signY', s.y); if (s.y - 1.2 * s.k < 5.2) fails.push(`${nm}: the sign at ${e.x} over the mouth of the gate (${s.y})`); if (s.y > P0.rooms[0].h - 0.8) fails.push(`${nm}: the sign at ${e.x} in the ceiling (${s.y})`); const to = V(e.x, s.y, s.z); for (const from of [[W / 2, 15.5], [e.x, 15.5], [e.x + (e.x > W / 2 ? -9 : 9), 14]]) { const p = V(from[0], 1.65, from[1]); if (w.boxFree(p.x - 0.4, 0.1, p.z - 0.4, p.x + 0.4, 1.8, p.z + 0.4) && !w.los(p, to)) fails.push(`${nm}: the sign at ${e.x} hidden from ${from}`); } }
    if (!w.los(V(e.x, 1.65, 14), V(e.x, 1.6, 0.5))) fails.push(`${nm}: the gate at ${e.x} hidden from in front`);
  }
  // A
  bodies(w, nm, zones(w), 26, seed);
  // B
  { let c = null; const r = P0.rooms[0]; for (let x = W / 2 - 8; x < W / 2 + 8 && !c; x++) if (w.boxFree(x - 1, 0.05, 9, x + 1, r.h - 1.5, 11)) c = x; if (c) { S.put(c, 0, 10); let hi = 0, t = 0; S.K.hit.add('jump'); S.K.down.add('jump'); for (; t < 360; t++) { S.frame(1 / 60); S.K.down.add('jump'); hi = Math.max(hi, P.pos.y); if (t > 10 && P.grounded) break; } S.K.down.clear(); stat('jump', hi); stat('air', t / 60); if (hi < 1.8 || t >= 360) fails.push(`${nm}: a jump of ${hi.toFixed(2)} m, ${(t / 60).toFixed(1)} s`); }
    for (const q of P0.rooms.filter((r) => r.kind === 'tube' || r.tube || r.kind === 'live').slice(0, 3)) { const x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2; if (!w.boxFree(x - 0.5, 0.05, z - 0.5, x + 0.5, 3, z + 0.5)) continue; S.put(x, 0, z); P.vel.y = 40; P.grounded = false; let hi = 0; for (let t = 0; t < 400; t++) { S.frame(1 / 60); hi = Math.max(hi, P.pos.y + P.height); } if (hi > q.h + 0.01) fails.push(`${nm}: through the ceiling of a ${q.kind} (${hi.toFixed(2)} of ${q.h})`); if (P.pos.y > 1.5) fails.push(`${nm}: hangs at the ceiling of a ${q.kind}`); } }
}
// B, for the rest of what falls: a foe let go of, a foe's leap (down when it was told to be), what is thrown, what is dropped
{ const w = S.area(10, 'combat', 'station', 4242 + s0, {}), GM = G.game, rng = new G.RNG(s0), K9 = G.Station.GRAV; S.enter(w); GM.state = 'playing'; G.enemies.list.length = 0; let c; for (let i = 0; i < 3000; i++) { c = w.randomOpenCell(rng); if (w.boxFree(c.x - 3, c.y + 0.1, c.z - 3, c.x + 7, c.y + 5, c.z + 3)) break; }   // (room for it to go at you while it falls)
  P.pos.set(c.x + 6, c.y, c.z); const at = V(c.x, c.y + 3, c.z), e = G.enemies.spawn(G.ENEMY_BY_ID.ghoul_normal || G.ENEMY_BY_ID.zombie_normal || G.ENEMY_BY_ID.skeleton_normal, 10, at, {}), run = (n, f) => { let t = 0; for (; t < n; t += 1 / 60) { e.atkCd = 9; e.dodgeCd = 9; e._a2t = null; try { G.enemies.update(1 / 60); } catch (x) { /* a picture */ } if (f(t)) break; } return t; };
  if (!e) fails.push('no foe came'); else { e.pos.copy(at); e.vel.set(0, 0, 0); e.grounded = false; let from = 0; const t = run(5, (q) => { if (e.pos.y > c.y + 2.99) from = q; return e.pos.y <= c.y + 0.05; }) - from, want = Math.sqrt(6 / (22 * K9)); stat('foe falls', t); if (Math.abs(t - want) > 0.12) fails.push(`a foe falls three metres in ${t.toFixed(2)} s, not ${want.toFixed(2)}`); e.pos.set(c.x, c.y, c.z); e.vel.set(0, 0, 0); e.grounded = true; e.leapUp(9, null, 0.8); const u = run(3, (q) => q > 0.1 && e.pos.y <= c.y + 0.05); if (Math.abs(u - 0.8) > 0.06) fails.push(`a leap of 0.8 s comes down after ${u.toFixed(2)}`); }
  G.combat.spawnProjectile({ pos: V(c.x, c.y + 1.6, c.z), vel: V(0, 6, 0), grav: 18, owner: 'player', life: 9, kind: 'arrow', radius: 0.1, speed: 6 }); const p = G.combat.projectiles[G.combat.projectiles.length - 1]; if (!p || Math.abs(p.grav - 18 * K9) > 0.01) fails.push('what is thrown weighs as much as elsewhere'); const b = G.ItemPhys.body({ mass: 1, mat: 'metal', half: { x: 0.1, y: 0.1, z: 0.1 } }); if (Math.abs(b.g - 14 * K9) > 0.01) fails.push('what is dropped weighs as much as elsewhere'); }
// the other places
{ const seed = Math.imul(s0, 2654435761) >>> 0, two = [['shop', () => { S.setup('station', 10, seed, 'shop'); return (G.world = G.LevelGen.shop(10, seed)); }], ['room', () => { S.setup('station', 10, seed, 'event'); return (G.world = G.LevelGen.room(10, seed, 'event')); }], ['boss', () => { S.setup('station', 10, seed, 'boss'); return (G.world = G.LevelGen.boss(10, seed, 'fb_station')); }]];
  for (const [k, f] of two) { let w; try { w = f(); } catch (e) { fails.push(`${k} ${seed}: threw ${String(e.stack).split('\n').slice(0, 3).join(' | ')}`); continue; } if (w.gravK !== G.Station.GRAV) fails.push(k + ': another weight'); const cx = w.W / 2, L = [[0, -13, w.W, w.D + 12, k === 'boss' ? 18 : 9]]; if (k === 'boss') { L[0][3] = w.arenaD; L.push([cx - 5.5, w.arenaD, cx + 5.5, w.D + 14, 7], [cx - 11.5, w.arenaD, cx - 5.5, w.D, 7]); if (w.slideDoor) w.slideDoor.col.alive = false; } bodies(w, `${k} ${seed}`, L, k === 'boss' ? 30 : 14, seed); } }
console.log('PART ' + JSON.stringify({ fails, st })); process.exit(0);
