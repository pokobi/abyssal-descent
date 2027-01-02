'use strict';
// The 二輪兵's motorcycle (js/bike.js) ridden with no page over every field and its guardian's room, this way and that, all out, sliding, jumping,
// charging, up the walls, on the hook and with 大跳躍: nowhere in a solid, never out of the bounds, never left where no floor of the area is, and
// how often it is held up with the way before it open.
//   node tests/bike_ride.js [field ...]     (SEC=24: seconds of each ride)
const cp = require('child_process');
const ONE = process.env.BR_FIELD;
if (!ONE) {
  const H = require('./headless/game.js'), L = process.argv.slice(2).length ? process.argv.slice(2) : H.keys.concat(['lobby', 'final']); let bad = 0;
  for (const f of L) for (const [n, k] of f === 'lobby' ? [[0, 'combat']] : f === 'final' ? [[30, 'boss']] : [[2, 'combat'], [9, 'combat'], [5, 'boss']]) {
    const r = cp.spawnSync(process.execPath, ['--max-old-space-size=1800', __filename], { env: Object.assign({}, process.env, { BR_FIELD: f, BR_AREA: String(n), BR_KIND: k }), encoding: 'utf8', maxBuffer: 1 << 24 });
    process.stdout.write(r.stdout || ''); if (r.status) { bad++; if (!/FAIL/.test(r.stdout || '')) console.log('FAIL ' + f + ' ' + n + ': ' + String(r.stderr || r.signal).slice(-400)); }
  }
  console.log(bad ? bad + ' bad' : 'all good'); process.exit(bad ? 1 : 0);
}
const H = require('./headless/game.js'), G = H.G, P = H.P, K = H.K, F = 1 / 60, I = G.input, BK = G.Bike, V = G.U.V;
const rng = new G.RNG(91), R = () => rng.next();
I.mouse = [false, false, false]; I.mpressed = [false, false, false]; I.wheel = 0; BK.hud = () => {};
P.cls = 'rider'; let w;
if (ONE === 'lobby') { G.Lobby.enter({ quiet: true }); G.Lobby.setClass('rider'); w = G.world; } else if (ONE === 'final') { G.Run.set('extra', 1); w = H.area(G.Run.areas(), 'boss', 'halls', 7, { diff: { id: 'extra', lv: 1 } }); P.pos.set(w.arenaCenter.x, 0.02, w.arenaCenter.z + 6); } else { w = H.area(+process.env.BR_AREA, process.env.BR_KIND, ONE, 7); H.enter(w); }
 G.game.state = 'playing'; P.resetRun(); G.enemies.list.length = 0;
G.combat.damagePlayer = () => 0; P.fellInPit = function () { this.fell = true; };
const A = G.abilities, SEC = +process.env.SEC || 24, start = P.pos.clone(), cells = [start], roofOf = G.enemies.Enemy.prototype.overRoof;
if (ONE === 'lobby') { const o = G.Lobby.LAYOUT.origin, r = G.Lobby.LAYOUT.range; for (const q of [[0, 6], [-9, 3], [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2], [r.x1 - 6, r.z0 + 4], [9, 3]]) cells.push(V(q[0] + o.x, 0.02, q[1] + o.z)); } // (within its walls: the cells of its net reach past them)
else for (let i = 0; i < 5; i++) { const c = w.randomOpenCell && w.randomOpenCell(rng); if (c) { const y = w.floorBelow(c.x, (c.y || 0) + 3, c.z); if (y > -50) cells.push(V(c.x, y, c.z)); } }
let embed = 0, out = 0, falls = 0, held = 0, open = 0, lost = 0, ults = 0, hooks = 0, walls = 0, offs = 0, far = 0, t = 0, roofs = []; const where = [], say = (k) => { if (where.length < 6) where.push(k + ' ' + [P.pos.x, P.pos.y, P.pos.z].map((v) => v.toFixed(1)).join('/') + ' ' + (P.bike ? P.bike.k : '-')); };
for (let n = 0; n < cells.length; n++) {
  H.put(cells[n].x, cells[n].y, cells[n].z); BK.reset(); P.perks = n % 2 ? ['rider_1b', 'rider_2b'] : ['rider_2a']; P.recalc(); P.yaw = R() * 6.28; P.pitch = 0; let embN = 0, stuck = 0;
  for (let i = 0; i < SEC * 60; i++) {
    G.Classes.state().core = 100; if (!BK.on()) { offs++; P.grappleCd = 0; BK.mount(); }
    const ph = i % 600; if (i % 45 === 0) P.yaw += (R() - 0.5) * 2; if (i % 90 === 50) P.pitch = (R() - 0.5) * 1.2; if (ph > 300 && ph < 360) P.pitch = -0.4;
    K.down = new Set(['forward']); K.hit = new Set(); if (ph < 140) K.down.add('sprint'); if (ph % 110 === 70) { K.hit.add('jump'); K.down.add('jump'); } if (ph % 110 > 70 && ph % 110 < 90) K.down.add('jump'); if (ph % 150 === 100 || ph % 110 === 95) K.hit.add('crouch');
    I.mouse[2] = ph > 200 && ph < 230; I.mpressed[0] = ph === 225; if (n % 2 && ph === 470) { P.grappleCd = 0; K.hit.add('grapple'); }
    if (ph === 300) { const u = P.skills[0]; u.cd = 0; A.cast(u); ults++; } if (ph === 350 && BK.airborne()) A.cast(P.skills[0]);
    const a = P.pos.clone();
    try { H.frame(F); } catch (e) { console.log('FAIL ' + ONE + ' threw ' + e.stack.split('\n').slice(0, 4).join('|')); process.exit(1); }
    BK.tick(F); t += F; const s = P.bike; if (s && s.k === 'hook') hooks++; if (s && s.up[1] < 0.5) walls++;
    if (P.fell) { P.fell = false; falls++; H.put(cells[n].x, cells[n].y, cells[n].z); BK.reset(); continue; }
    if (H.embed()) { if (++embN === 6) { embed++; say('in'); } } else embN = 0;
    if (!P.inBounds(P.pos.x, P.pos.y, P.pos.z)) { out++; say('out'); }
    if (s && (s.k === 'ride' || s.k === 'swing') && P.grounded && s.up[1] === 1) {
      const d = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), q = w.sweepBody(P.pos, d, 1.6, P.hw, P.height, { climb: 0.5 });
      if (q.went > 1.5) { open++; if (s.spd < 3.5) { if (++stuck > 12) { held++; if (stuck === 13) say('held'); } } else stuck = 0; } else stuck = 0;
    }
    if (ph === 599 && P.grounded) { const i2 = w.navIdx(P.pos.x, P.pos.z, P.pos.y); if (i2 < 0) { lost++; say('lost'); } if (roofOf.call({ pos: P.pos }, P.pos.x, P.pos.z)) roofs.push([P.pos.x, P.pos.y, P.pos.z].map((v) => v.toFixed(1)).join('/')); }
    void a; void far;
  }
}
BK.reset(); const pc = open ? held / open * 100 : 0, ok = !embed && !out && !roofs.length && pc < 1;
console.log(`${ok ? 'ok   ' : 'FAIL '}${ONE} ${process.env.BR_AREA} ${process.env.BR_KIND}: ${t.toFixed(0)} s; in solids ${embed}, out ${out}, on roofs ${roofs.length} ${roofs.slice(0, 3).join(' ')}, held up ${pc.toFixed(2)}%, falls ${falls}, got off ${offs - cells.length}, off the cells ${lost}, leaps ${ults}, hook ${(hooks / 60).toFixed(0)} s, walls ${(walls / 60).toFixed(0)} s ${where.join('; ')}`);
process.exit(ok ? 0 : 1);
