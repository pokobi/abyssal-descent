'use strict';
// A body put along by another's - pushed out of a guardian's round, carried in its grip, or the same told to a guest by the host - goes no
// farther than there is room on the way (player.js carry, world.js sweepBody), and never comes out on the far side of a thin wall: the wall of
// light of the last field is 0.6 m through, and one set down behind it was out of the fight, and of the way to the rift, for good.
// The game's own lines are read and run (fboss_foundry.js, fboss_flooded.js, coop/client.js) in a world of a few boxes. No browser (a second).
//   node tests/carry_check.js            (exit code 0 = all fine; JSDIR=<dir>: another copy's js/, one of before 2026-12-26 fails)
const fs = require('fs'), vm = require('vm'), path = require('path');
const JS = process.env.JSDIR || path.join(__dirname, '..', 'js'), src = (f) => fs.readFileSync(path.join(JS, f), 'utf8').replace(/\r/g, '');
const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
class V3 {
  constructor(x, y, z) { this.set(x || 0, y || 0, z || 0); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } clone() { return new V3(this.x, this.y, this.z); } copy(o) { return this.set(o.x, o.y, o.z); }
  add(o) { return this.set(this.x + o.x, this.y + o.y, this.z + o.z); } sub(o) { return this.set(this.x - o.x, this.y - o.y, this.z - o.z); }
  addScaledVector(o, k) { return this.set(this.x + o.x * k, this.y + o.y * k, this.z + o.z * k); } multiplyScalar(k) { return this.set(this.x * k, this.y * k, this.z * k); }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; } length() { return Math.sqrt(this.lengthSq()); } normalize() { return this.multiplyScalar(1 / (this.length() || 1)); }
}
const V = (x, y, z) => new V3(x, y, z);
const any = () => { const f = function () {}, p = new Proxy(f, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'prototype' ? t.prototype : p), set: () => true, apply: () => p, construct: () => p }); return p; };
const stub = any(), G0 = { U: new Proxy({ V, clamp: (x, a, b) => Math.min(b, Math.max(a, x)) }, { get: (t, k) => t[k] || stub }), TUNNEL_TOP: 4 };
const G = new Proxy(G0, { get: (t, k) => (k in t || k === 'Arrival' ? t[k] : stub) });
const ctx = { G, THREE: new Proxy({ Vector3: V3 }, { get: (t, k) => t[k] || stub }), window: {}, document: stub, localStorage: stub, navigator: stub, console, performance, setTimeout };
vm.createContext(ctx);
for (const f of ['world.js', 'player.js']) { try { vm.runInContext(src(f), ctx); } catch (e) { /* (what comes after the class wants more of the game) */ } }
const World = G0.World, Player = G0.Player;
if (!World || !Player) { console.log('FAIL world.js or player.js could not be read here'); process.exit(1); }

// the last field as it stands in the fight: a floor, the wall of light over its south end; and beside it whatever the case wants
const HW = 0.35, H = 1.8;
function field(more) {
  const w = Object.create(World.prototype); Object.assign(w, { W: 76, D: 130, colliders: [], hash: new Map(), stamp: 0, exits: [], pp: false });
  w.addCollider(0, -1, 0, 76, 0, 130); w.addCollider(0, -40, 63.7, 76, 80, 64.3); for (const b of more || []) w.addCollider(...b);
  G0.world = w; return w;
}
function body(x, z, y) { const P = Object.create(Player.prototype); Object.assign(P, { pos: V(x, y || 0, z), vel: V(), hw: HW, height: H, standH: H, crouchH: 1.1, dead: false }); return P; }
const free = (P) => G0.world.bodyFree(P.pos, HW, H), at = (P) => [P.pos.x, P.pos.y, P.pos.z].map((v) => Math.round(v * 100) / 100).join(', ');

// ---- the lines themselves
const line = (f, re) => { const m = re.exec(src(f)); if (!m) { check(false, f + ': the line this reads is no longer there'); return null; } return m[1]; };
const heap = line('fboss_foundry.js', /if \(this\.sink < 0\.5 && this\.flat < 0\.5\) \{\n([\s\S]*?)\n        \}\n/);
const basin = line('fboss_flooded.js', /(const bp = J\.body\.getWorldPosition\(V\(\)\)[^\n]*\n[^\n]*)\n/);
const told = line('coop/client.js', /\n( *if \(o\.dp && [^\n]*)\n/);
const run = (code, args) => vm.runInContext(`(function (${Object.keys(args).join(', ')}) { ${code} })`, ctx).apply(args.self, Object.values(args));
const byHeap = (P, x, z) => run(heap, { self: { pos: V(x, 0, z) }, P, V });
const byBasin = (P, x, z) => run(basin, { self: {}, P, V, J: { body: { getWorldPosition: (v) => v.set(x, 0, z) } } });
// (a guest: the host works its push out on the guest's place as it knows it and sends what came of it; the guest's page puts it on)
const byWord = (P, x, z) => { const h = body(P.pos.x, P.pos.z, P.pos.y); byHeap(h, x, z); const dp = h.pos.clone().sub(P.pos); run(told, { self: {}, P, V, BS: {}, o: { dp: [dp.x, dp.y, dp.z] } }); };

console.log('-- by the wall of light');
if (heap && basin && told) for (const [name, by] of [['the great heap of the foundry', byHeap], ['the beast of the flooded place', byBasin], ['a guest, by the host\'s word', byWord]]) {
  let worst = 0, inIt = 0, n = 0;
  for (const z0 of [60, 61, 62, 62.8, 63.3]) for (const back of [0.4, 1, 2, 3]) for (const side of [-1.5, 0, 0.7]) {
    field(); const P = body(38, z0);
    for (let k = 0; k < 30; k++) by(P, 38 + side, z0 - back); // (it stays there half a second)
    n++; worst = Math.max(worst, P.pos.z); if (!free(P)) inIt++;
  }
  check(worst < 63.7 && !inIt, `${name} comes up from the field's side, ${n} ways: none out behind the wall (the farthest at z ${worst.toFixed(2)}), none left in it (${inIt})`);
}
console.log('-- and as before where nothing is in the way');
if (heap && basin && told) {
  field(); let P = body(38, 40); byHeap(P, 38, 38); check(Math.abs(P.pos.z - 42.1) < 0.02 && P.pos.x === 38, 'out of the heap\'s round at once, all 4.1 m of it (' + at(P) + ')');
  P = body(38, 40); byBasin(P, 38, 38); check(Math.abs(P.pos.z - 41.3) < 0.02, 'out of the beast\'s, 3.3 m (' + at(P) + ')');
  P = body(38, 40); byWord(P, 38, 38); check(Math.abs(P.pos.z - 42.1) < 0.02, 'a guest the same (' + at(P) + ')');
  P = body(38, 40); byHeap(P, 30, 30); check(at(P) === '38, 0, 40', 'one outside its round: let be');
}
if (Player.prototype.carry) {
  let P;
  field(); P = body(38, 63); P.carry(V(3, 0, 3)); check(P.pos.z < 63.36 && P.pos.x > 40.8, 'met on a slant: along the wall for the rest of it (' + at(P) + ')');
  field([[40, 0, 30, 41, 0.4, 50]]); P = body(38, 40); P.carry(V(2.5, 0, 0)); check(P.pos.x > 40.4 && P.pos.y > 0.39 && free(P), 'a low step: up onto it (' + at(P) + ')');
  field([[30, 5, 30, 50, 5.2, 50]]); P = body(38, 40); P.carry(V(0, 9, 0)); check(P.pos.y > 2.8 && P.pos.y + H <= 5, 'lifted: no farther than the floor above (' + at(P) + ')');
  field([[37, 0, 39, 39, 3, 41]]); P = body(38, 40); P.carry(V(0.5, 0, 0)); check(free(P), 'one already deep in something: moved out of it (' + at(P) + ')');
  field(); P = body(38, 40); P.carry(V()); check(at(P) === '38, 0, 40', 'by nothing: not moved');
} else check(false, 'player.js carry is not there');
console.log(fails.length ? `\nCARRY CHECK FAILED (${fails.length})\n  ` + fails.join('\n  ') : '\nCARRY CHECK PASSED');
process.exit(fails.length ? 1 : 0);
