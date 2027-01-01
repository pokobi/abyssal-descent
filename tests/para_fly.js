'use strict';
// The 空挺兵's flights with no page: over every field, the jump key held down with fuel without end, this way and that, against the walls and
// under the ceilings, with 全開噴射 and with 急加速. Nowhere in a solid, never out of the bounds, never higher than the pack goes over the last
// floor, and never let down on a roof (the ground of it closed off under it) or where no floor of the area is.
//   node tests/para_fly.js [field ...]     (SEC=30: seconds of each flight)
const cp = require('child_process'), path = require('path');
const ONE = process.env.PF_FIELD;
if (!ONE) {
  const H = require('./headless/game.js'), L = process.argv.slice(2).length ? process.argv.slice(2) : H.keys; let bad = 0;
  for (const f of L) for (const n of [2, 9]) {
    const r = cp.spawnSync(process.execPath, ['--max-old-space-size=1800', __filename], { env: Object.assign({}, process.env, { PF_FIELD: f, PF_AREA: String(n) }), encoding: 'utf8', maxBuffer: 1 << 24 });
    process.stdout.write(r.stdout || ''); if (r.status) { bad++; if (!/FAIL/.test(r.stdout || '')) console.log('FAIL ' + f + ' ' + n + ': ' + String(r.stderr || r.signal).slice(-300)); }
  }
  console.log(bad ? bad + ' bad' : 'all good'); process.exit(bad ? 1 : 0);
}
const H = require('./headless/game.js'), G = H.G, P = H.P, K = H.K, F = 1 / 60;
const PA = G.Para; void path; PA.hud = () => {}; G.ParaFx = null; PA.phone = () => false;
const rng = new G.RNG(77), R = () => rng.next ? rng.next() : rng.float();
P.cls = 'para'; const w = H.area(+process.env.PF_AREA, 'combat', ONE, 7); H.enter(w); P.resetRun(); G.enemies.list.length = 0;
G.combat.damagePlayer = () => 0; P.fellInPit = function () { this.fell = true; };
const fits = (e) => Math.round(e * 10) / 10, probe = G.enemies.list, roofOf = G.Enemy && G.Enemy.prototype.overRoof;
void probe; void fits;
let start = P.pos.clone(), falls = 0, embed = 0, out = 0, high = 0, lands = 0, roofs = [], off = [], t = 0, maxY = -99, bursts = 0;
const SEC = +process.env.SEC || 24, cells = [start];
for (let i = 0; i < 5; i++) { const c = w.randomOpenCell && w.randomOpenCell(rng); if (c) { const y = w.floorBelow(c.x, (c.y || 0) + 3, c.z); if (y > -50) cells.push(new H.THREE.Vector3(c.x, y, c.z)); } }
for (let n = 0; n < cells.length; n++) {
  H.put(cells[n].x, cells[n].y, cells[n].z); PA.reset(); P.perks = n % 2 ? ['para_1b', 'para_2a'] : ['para_2a']; P.recalc(); P.yaw = R() * 6.28; let embN = 0, upN = 0;
  for (let i = 0; i < SEC * 60; i++) {
    G.Classes.state().fuel = 100; const ph = i % 420, up = ph < 330;
    if (i % 50 === 0) P.yaw += (R() - 0.5) * 2.6; if (i % 120 === 60) P.pitch = (R() - 0.5) * 2;
    K.down = new Set(['forward'].concat(up ? ['jump'] : [])); K.hit = new Set(ph === 0 ? ['jump'] : []); if (up && i % 75 === 40) { K.hit.add('sprint'); K.down.add('sprint'); bursts++; }
    try { H.frame(F); } catch (e) { console.log('FAIL ' + ONE + ' threw ' + e.stack.split('\n').slice(0, 3).join('|')); process.exit(1); }
    PA.tick(F); t += F; maxY = Math.max(maxY, P.pos.y);
    if (P.fell) { P.fell = false; falls++; H.put(cells[n].x, cells[n].y, cells[n].z); PA.reset(); }
    if (H.embed()) { if (++embN === 6) { embed++; if (process.env.V) console.log('embed', P.pos); } } else embN = 0;
    if (!P.inBounds(P.pos.x, P.pos.y, P.pos.z)) out++;
    if (up && P.jet && PA.J.base !== null && P.vel.y > 0.5 && P.pos.y > PA.J.base + PA.high() + 0.7) { if (++upN === 45) { high++; if (process.env.V) console.log('high', P.pos, P.vel.y, PA.J.base); } } else upN = 0; // (off a ledge it was rising over, it slows first)
    if (ph === 419 && P.grounded) { lands++; const y = P.pos.y; if (roofOf && roofOf.call({ pos: P.pos }, P.pos.x, P.pos.z)) roofs.push([P.pos.x, y, P.pos.z].map((v) => v.toFixed(1)).join('/')); const i2 = w.navIdx(P.pos.x, P.pos.z, y); if (i2 < 0) off.push([P.pos.x, y, P.pos.z].map((v) => v.toFixed(1)).join('/')); }
  }
}
const ok = !embed && !out && !high && !roofs.length;
console.log(`${ok ? 'ok   ' : 'FAIL '}${ONE} ${process.env.PF_AREA}: ${t.toFixed(0)} s, up to ${maxY.toFixed(1)} m, ${lands} landings, ${falls} falls, ${bursts} bursts; in solids ${embed}, out ${out}, too high ${high}, on roofs ${roofs.length} ${roofs.slice(0, 4).join(' ')}, off the map's cells ${off.length} ${off.slice(0, 3).join(' ')}`);
process.exit(ok ? 0 : 1);
