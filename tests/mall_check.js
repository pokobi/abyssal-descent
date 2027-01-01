'use strict';
// The shopping mall (js/field_mall.js), laid out and walked in without a browser (some minutes): thirty seeds of it.
//   - the same dice give the same ground; every storey, every gate, every chest and both ends of every escalator can be walked to;
//   - a body that runs, dashes and jumps eight ways from open places never ends in a wall, under a floor or out of the building;
//   - an escalator carries whoever stands on it to its end, down or up, and nobody is held in anything on the way; walked with it is
//     quicker than walked against, and against it you still get on; a moving walk the same;
//   - from the middle of the plaza each gate is seen whole, no two boards over the gates lie near each other.
//   node tests/mall_check.js [-n 30] [-from 0] [-v]     (exit code 0 = all fine)
const { spawnSync } = require('child_process');
const argv = process.argv.slice(2), num = (k, d) => (argv.includes(k) ? +argv[argv.indexOf(k) + 1] : d), N = num('-n', 30), FROM = num('-from', 0), V = argv.includes('-v');
if (!argv.includes('--part')) {
  let bad = 0, runs = 0;
  for (let i = FROM; i < FROM + N; i += 5) { const r = spawnSync(process.execPath, ['--max-old-space-size=1800', __filename, '--part', '-from', String(i), '-n', String(Math.min(5, FROM + N - i))].concat(V ? ['-v'] : []), { encoding: 'utf8', maxBuffer: 16 << 20, timeout: 600000 }); const o = String(r.stdout || ''), m = /^PART (\d+) (\d+)$/m.exec(o); process.stdout.write(o.replace(/^PART.*$/gm, '').replace(/\n+/g, '\n').replace(/^\n/, '')); if (!m) { bad++; console.log(`FAIL seeds ${i}..: the process ended with ${r.status} ${String(r.stderr).slice(-300)}`); } else { bad += +m[1]; runs += +m[2]; } }
  console.log(`${N} seeds, ${runs} runs`); console.log(bad ? `MALL CHECK FAILED (${bad})` : 'MALL CHECK PASSED'); process.exit(bad ? 1 : 0);
}
const S = require('./headless/game.js'), { G } = S, P = G.player, F = G.FieldGen, K = S.K, DT = 1 / 60;
let bad = 0, runs = 0; const say = (n, s) => { bad++; if (bad < 30) console.log(`FAIL ${n}: ${s}`); };
const sum = (w) => { let h = 7; for (const c of w.colliders) for (const v of [c.x0, c.y0, c.z0, c.x1, c.y1, c.z1]) h = (Math.imul(h, 31) + Math.round(v * 1000)) | 0; return h + ':' + w.colliders.length; };
const step = (w) => { S.frame(DT); F.tickMovers(w, DT); };
for (let i = FROM; i < FROM + N; i++) {
  const kind = ['combat', 'combat', 'elite', 'defense'][i % 4], area = 1 + (i % 3), seed = (i * 2654435761 + 4321) >>> 0, a = sum(S.gen('mall', area, seed, { kind })), w = S.gen('mall', area, seed, { kind }), I = w.mallInfo, name = `seed ${seed} ${kind}`;
  if (!I) { say(name, 'not laid out as the mall'); continue; }
  if (sum(w) !== a) say(name, 'the same seed gave another ground');
  S.enter(w); const R = w.reachMask, at = (n) => { const c = n % w.N; return [(c % w.Wn) - w.xo + 0.5, w.nf[n], ((c / w.Wn) | 0) - w.zo + 0.5]; };
  const open = [], n0 = [0, 0, 0], n1 = [0, 0, 0]; for (let n = 0; n < R.length; n++) { if (w.nb[n] || w.nf[n] < -0.3) continue; const L = Math.round(w.nf[n] / 5); if (L > 2 || Math.abs(w.nf[n] - L * 5) > 0.05) { if (R[n]) open.push(n); continue; } n0[L]++; if (R[n]) { n1[L]++; open.push(n); } }
  for (let L = 0; L < I.nf; L++) if (n1[L] < n0[L] * 0.985 || n0[L] < 900) say(name, `storey ${L + 1}: ${n1[L]} of ${n0[L]} m2 walked to`);
  for (const e of w.exits) { const n = w.navIdx(e.x, 3.5, 0.5); if (n < 0 || !R[n]) say(name, 'gate not reached'); }
  for (const c of w.interactables) if (c.type === 'chest') { let ok = false; for (const [x, z] of [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]]) { const n = w.navIdx(c.pos.x + x, c.pos.z + z, c.pos.y); if (n >= 0 && R[n] && Math.abs(w.nf[n] - c.pos.y) < 1) ok = true; } if (!ok) say(name, `chest at ${c.pos.x.toFixed(1)} ${c.pos.y.toFixed(1)} ${c.pos.z.toFixed(1)} not reached`); }
  // the gates: seen from the plaza, their boards apart
  const xs = w.exits.map((e) => e.x).sort((p, q) => p - q); for (let k = 1; k < xs.length; k++) if (xs[k] - xs[k - 1] < 11) say(name, `gates ${xs[k] - xs[k - 1]} m apart`);
  const V3 = G.player.pos.constructor; for (const e of w.exits) for (const [x, z] of [[e.x, 15], [w.W / 2, 15.5], [e.x + 5, 14], [e.x, 24]]) for (const [dx, y] of [[0, 2], [0, 6], [-2, 1.2], [2, 1.2]]) { if (z === 24) { const q = w.raycast(new V3(x + 0.3, 4, 24), new V3(0, 0, -1), 10); if (q && q.t < 9.9) continue; } const o = new V3(x, 1.65, z), d = new V3(e.x + dx - x, y - 1.65, 0.5 - z), L = d.length(); d.multiplyScalar(1 / L); const h = w.raycast(o, d, L - 0.2); if (h && h.t < L - 0.25 && h.c && !h.c.bars && (z < 20 || h.c.y1 < 3.3)) say(name, `the gate at ${e.x} hidden from ${x.toFixed(0)} ${z}: ${[h.c.x0, h.c.y0, h.c.z0].map((v) => v.toFixed(1))}`); }
  // the body thrown about
  let q = (seed % 9973) + 1; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 26; k++) for (let d = 0; d < 8; d++) {
    const [x, y, z] = at(open[Math.floor(rnd() * open.length)]); S.put(x, y, z); if (S.embed()) continue; runs++; P.yaw = d * Math.PI / 4; K.down.add('forward'); if (rnd() < 0.7) K.down.add('sprint'); const jump = rnd() < 0.7, dash = rnd() < 0.4; let was = '';
    for (let t = 0; t < 100; t++) {
      if (jump && t % 22 === 5) { K.hit.add('jump'); K.down.add('jump'); } if (t % 22 === 9) K.down.delete('jump'); if (dash && t === 30) { K.hit.add('dash'); } if (t === 55) P.yaw += (rnd() - 0.5) * 2;
      step(w); const p = P.pos; if (p.y < -0.3 || p.y > I.nf * 5 + 3 || p.x < 0.05 || p.x > w.W - 0.05 || p.z > w.D + 0.05 || p.z < -0.4) { was = 'left the building'; break; }
    }
    K.down.clear(); for (let t = 0; t < 20; t++) step(w); if (!was && S.embed()) was = 'stands in something'; if (was) say(name, `${was}: from ${x.toFixed(1)} ${y.toFixed(2)} ${z.toFixed(1)} way ${d} to ${P.pos.x.toFixed(2)} ${P.pos.y.toFixed(2)} ${P.pos.z.toFixed(2)}`);
  }
  // carried: stood on, walked with, walked against
  for (const m of w.mall.ways) {
    const esc = m.k === 'esc', x = (m.x0 + m.x1) / 2, foot = esc ? m.e - m.s * 0.6 : m.z0 + 0.4, head = esc ? m.e + m.s * 10.7 : m.z1 - 0.4, fwd = esc ? m.up : m.dz > 0, z0 = fwd ? foot : head, z1 = fwd ? head : foot, y0 = m.y0 + (esc && !fwd ? 5 : 0), y1 = m.y0 + (esc && fwd ? 5 : 0), dir = Math.sign(z1 - z0), T = [];
    for (const how of [0, 1, -1]) {
      const a0 = how < 0 ? z1 : z0, b0 = how < 0 ? z0 : z1, ya = how < 0 ? y1 : y0, yb = how < 0 ? y0 : y1; S.put(x, ya, a0); P.yaw = (b0 > a0 ? 1 : 0) * Math.PI; if (how) K.down.add('forward'); let t = 0, em = 0; runs++;
      for (; t < 900; t++) { step(w); if (t % 5 === 0 && S.embed(0.05)) em++; if ((P.pos.z - b0) * Math.sign(b0 - a0) > -0.15) break; } K.down.clear(); T.push(t / 60);
      if (t >= 900) say(name, `${m.k} at ${x.toFixed(1)}: ${how < 0 ? 'against' : how ? 'with' : 'stood on'} it, only to ${P.pos.z.toFixed(1)} of ${b0.toFixed(1)}`); if (em) say(name, `${m.k} at ${x.toFixed(1)}: held in something ${em} times`); if (t < 900 && Math.abs(P.pos.y - yb) > 0.4) say(name, `${m.k} at ${x.toFixed(1)}: ended ${P.pos.y.toFixed(2)} high, not ${yb}`);
    }
    if (V && m === w.mall.ways[0]) console.log(name, JSON.stringify(I), m.k, 'stood', T[0].toFixed(1), 'with', T[1].toFixed(1), 'against', T[2].toFixed(1), 's'); if (!(T[1] < T[0] && T[1] < T[2])) say(name, `${m.k}: with it ${T[1].toFixed(1)} s, against ${T[2].toFixed(1)}, stood ${T[0].toFixed(1)}`);
    void dir;
  }
}
console.log(`PART ${bad} ${runs}`);
