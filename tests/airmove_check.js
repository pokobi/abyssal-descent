'use strict';
// Moving in the air (player.js): 壁ジャンプ, エアストレイフ, タップストレイフ, checked without a browser (some seconds): the page's own scripts in a
// bare node vm, the real movement of the player (update, physics) in a room of a few boxes, frame by frame, keys and mouse as given.
//   1 a jump off a wall: up and away from it, the speed along it kept, 15 m/s at most; once until the feet are down again; only near a wall
//   2 not off what bounds the map, a veil, a low step; not where a press held climbs the ledge; not where the floor is about to be there
//   3 the view turned with a side key: the flight turns with it (360 degrees a second at most), no faster and no slower than it was
//   4 forward pressed in the air: the flight swings to where one steers, a quarter turn at most, each press again
//   5 the same at 30, 60, 144 and 240 frames a second
//   node tests/airmove_check.js            (exit code 0 = all fine; REPO=<dir>: another copy)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.REPO ? path.resolve(process.env.REPO) : process.cwd();
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : k === Symbol.iterator ? function* () {} : stub()), set: () => true, apply: () => stub(), construct: () => stub() });
const store = { getItem: () => null, setItem() {}, removeItem() {} };
class V3 {
  constructor(x, y, z) { this.set(x || 0, y || 0, z || 0); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(o) { return this.set(o.x, o.y, o.z); } clone() { return new V3(this.x, this.y, this.z); } setY(y) { this.y = y; return this; }
  add(o) { return this.set(this.x + o.x, this.y + o.y, this.z + o.z); } sub(o) { return this.set(this.x - o.x, this.y - o.y, this.z - o.z); } multiplyScalar(k) { return this.set(this.x * k, this.y * k, this.z * k); }
  addScaledVector(o, k) { return this.set(this.x + o.x * k, this.y + o.y * k, this.z + o.z * k); } dot(o) { return this.x * o.x + this.y * o.y + this.z * o.z; } lengthSq() { return this.dot(this); } length() { return Math.sqrt(this.dot(this)); }
  normalize() { const l = this.length() || 1; return this.multiplyScalar(1 / l); } distanceToSquared(o) { return (this.x - o.x) ** 2 + (this.y - o.y) ** 2 + (this.z - o.z) ** 2; } distanceTo(o) { return Math.sqrt(this.distanceToSquared(o)); }
}
const THREE = new Proxy({ Vector3: V3, MathUtils: { degToRad: (x) => x * Math.PI / 180, clamp: (x, a, b) => Math.max(a, Math.min(b, x)) } }, { get: (t, k) => (k in t ? t[k] : stub()) });
const ctx = {
  THREE, document: stub(), console: { log() {}, warn() {}, error() {}, info() {} }, Math, JSON, Date, Promise, Map, Set, WeakMap, Symbol, Proxy, Reflect, Object, Array, Number, String, RegExp,
  setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, requestAnimationFrame() {}, performance: { now: () => 0 },
  localStorage: store, sessionStorage: store, navigator: { userAgent: '' }, location: { search: '', href: '', hostname: 'localhost' },
  addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, Image: function () {}, AudioContext: function () {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
const run = (f) => vm.runInContext(read('js/' + f + '.js'), ctx, { filename: 'js/' + f + '.js', timeout: 8000 });
const all = [...read('index.html').matchAll(/<script src="js\/([^"?]+)\.js/g)].map((m) => m[1]);
for (const f of all.slice(0, all.indexOf('player') + 1)) { try { run(f); } catch (e) { if (['util', 'input', 'world', 'player'].includes(f)) { console.log('FAIL js/' + f + '.js does not run here: ' + e.stack); process.exit(1); } } }
const G = ctx.G, fails = [], check = (ok, what) => { if (!ok) fails.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

// ---------------- the room and the one in it ----------------
const I = G.input, K = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space' };
G.BIND = Object.assign(G.BIND || {}, {}); for (const a in K) G.BIND[a] = [K[a]];
G.save = { data: { settings: { sens: 1, adsSens: 1, sprintTap: false } }, write() {}, mark() {} };
const heard = [], jumps = [];
G.sfx = new Proxy({ wallJump: (s) => heard.push(s) }, { get: (t, k) => (k in t ? t[k] : () => {}) }); G.fx = stub(); G.ui = stub(); G.scene = stub();
G.weapons = { adsT: 0, curStats: null, meleeMoveMul: () => 1, reloadBlocksSprint: () => false, aimStill: () => 1, adsZoom: () => 1 };
G.abilities = {}; G.combat = { slowK: () => 1, unmoved: () => false }; G.enemies = { inRadius: () => [], list: [] }; G.bosses = { list: [], all: () => [] };
G.buffs = { emit: (n, c) => { if (n === 'onJump') jumps.push(c); }, dirtyIf() {} };
G.Strata = { ladders: [], ropes: [], onRope: false, support() {}, atLadder: () => true, ladder: () => false }; for (const k of ['SkillCast', 'Rewind', 'Classes', 'ArmorSet', 'Arrival', 'Elem', 'Water', 'Terrain', 'InvUI', 'CastAnim', 'Avatar']) G[k] = null;
G.game = { time: 100, state: 'playing', stage: 'combat', timeScale: 1, area: 1, run: {} };
// boxes: [x0, y0, z0, x1, y1, z1, what it is besides]; a floor under them all, z from -60 to 60
function room(boxes) {
  const w = Object.create(G.World.prototype);
  Object.assign(w, { W: 120, D: 120, hash: new Map(), colliders: [], stamp: 0, lavaZones: [], waterZones: [], fireSpots: [], exits: [], killY: -90, mats: {} });
  w.addCollider(0, -1, 0, 120, 0, 120);
  for (const b of boxes) Object.assign(w.addCollider(...b.slice(0, 6)), b[6] || null);
  return w;
}
function body(w, x, y, z, o) {
  G.world = w; const P = new G.Player(); G.player = P; o = o || {};
  P.pos.set(x, y, z); P.vel.set(...(o.v || [0, 0, 0])); P.yaw = o.yaw || 0; P.grounded = false; P.jumps = 1; P.lastShotT = -99; P.hp = 100;
  Object.assign(P.stats, { maxHp: 100, hpRegen: 0 }, o.st);
  P.has = () => false; P.updateStatuses = () => {}; P.updateGrapple = () => {}; P.refillPockets = () => {}; P.clsMove = () => 0; P.headRoom = () => true; P.handsBlocked = () => false; P.wetAt = () => false; P.pileReady = () => false;
  P.postMove = function () { this.speedH = Math.hypot(this.vel.x, this.vel.z); }; P.fellInPit = () => {};
  I.keys = {}; I.pressed = {}; I.released = {}; I.mx = I.my = 0; heard.length = jumps.length = 0; return P;
}
const hs = (P) => Math.hypot(P.vel.x, P.vel.z), DEG = 180 / Math.PI, head = (P) => Math.atan2(P.vel.x, P.vel.z) * DEG, turnOf = (a, b) => ((b - a + 540) % 360) - 180;
// each(t, f): what is done before the frame at t - keys down (f.down), pressed at that frame (f.press), degrees turned to the right (f.turn)
function play(P, secs, fps, each) {
  const dt = 1 / fps, n = Math.round(secs * fps);
  for (let i = 0; i < n; i++) {
    const f = (each && each(i * dt, P, i)) || {}; I.pressed = {}; for (const a of f.press || []) I.pressed[K[a]] = true; I.keys = {}; for (const a of (f.down || []).concat(f.press || [])) I.keys[K[a]] = true;
    I.mx = f.turn ? f.turn / DEG / 0.0021 : 0; G.game.time += dt; P.update(dt); if (f.stop) return i * dt;
  }
}
const at = (t0, a) => (t, P, i) => (Math.abs(t - t0) < 1e-6 || (t > t0 && !P._pressed) ? ((P._pressed = 1), { press: a }) : {});
const near = (a, b, e) => Math.abs(a - b) <= e, F = [30, 60, 144, 240];
// a wall whose face is at x = 60, the room to its left; the body beside it
const WALL = [60, 0, 0, 62, 12, 120], X = 60 - 0.352;

console.log('-- 壁ジャンプ');
let P;
for (const fps of F) {
  P = body(room([WALL]), X, 3, 60, { v: [0, -2, -8] }); let top = -9, y0 = 0; play(P, 0.02, fps); y0 = P.pos.y; const v0 = -P.vel.z; let first = null;
  play(P, 0.5, fps, (t, q, i) => { if (first === null && i > 0) first = [q.vel.x, q.vel.y, q.vel.z]; top = Math.max(top, q.pos.y); return i ? {} : { press: ['jump'] }; });
  check(first && near(-first[0], 1.8, 0.1) && first[1] > 6 && near(-first[2], v0, 0.4) && near(top - y0, 1.14, 0.06), `${fps} fps: off the wall at ${(-first[0]).toFixed(1)} m/s, up ${(top - y0).toFixed(2)} m, along it ${(-first[2]).toFixed(1)} of ${v0.toFixed(1)} m/s`);
}
check(heard.join() === 'stone' && jumps.length === 1 && jumps[0].air && jumps[0].wall, 'heard on what the wall is made of; a jump in the air to the boons');
P = body(room([WALL]), X, 3, 60, { v: [0, 0, -20] }); play(P, 0.02, 60, () => ({ press: ['jump'] })); check(near(hs(P), 15, 0.2), `faster than 15 m/s: ${hs(P).toFixed(1)}`);
const hop = (w, x, y, o, sec, each) => { const q = body(w, x, y, 60, o); play(q, sec || 0.1, 60, each || ((t, p, i) => (i === 1 ? { press: ['jump'] } : {}))); return heard.length; };
check(hop(room([WALL]), 60 - 0.35 - 0.2, 3) === 1 && hop(room([WALL]), 60 - 0.35 - 0.3, 3) === 0, '20 cm off the wall it is in reach, 30 cm off it not');
check(hop(room([WALL]), X, 4, { v: [-3, 0, 0] }, 0.4, (t, p, i) => (i === 9 ? { press: ['jump'] } : {})) === 1, 'the wall left a moment ago: still');
check(hop(room([WALL]), X, 4, { v: [-3, 0, 0] }, 0.5, (t, p, i) => (i === 18 ? { press: ['jump'] } : {})) === 0, 'left longer ago: no more');
check(hop(room([WALL, [57, 0, 0, 59, 12, 120]]), 59.5, 6, null, 1, (t, p, i) => (i % 12 === 5 ? { press: ['jump'] } : {})) === 1, 'between two walls, pressed again and again: once until the feet are down');
P = body(room([WALL]), X, 1.2, 60); play(P, 3, 60, (t, p, i) => (i === 1 || i === 100 ? { press: ['jump'] } : p.pos.x < X - 0.05 && i > 40 ? { down: ['right'] } : {}));
check(heard.length === 1 && jumps.length === 2, `the feet down again, then a jump off the ground (${jumps.length} jumps)`);
play(P, 0.3, 60, (t, p, i) => (i === 1 ? { press: ['jump'] } : {})); check(heard.length + jumps.length >= 3, 'and off a wall once more in the new flight, or the ground');
P = body(room([WALL]), X, 5, 60, { st: { maxJumps: 2 } }); play(P, 0.6, 60, (t, p, i) => (i === 1 || i === 15 ? { press: ['jump'] } : {})); check(jumps.length === 2 && jumps[0].wall && !jumps[1].wall, '二段ジャンプ is still there after it');
P = body(room([WALL, [40, 0, 58, 62, 12, 59.6]]), X, 4, 59.96); play(P, 0.05, 60, () => ({ press: ['jump'] })); check(P.vel.x < -1 && P.vel.z > 1 && near(hs(P), 1.8, 0.2), 'in a corner: out of it, between the two walls');
// how far off it throws you goes by how hard you came at it: [the speed into it, the keys to it, off the wall (m/s), as far as (m) with the keys let go of]
for (const [v0, name, out, far] of [[0, 'standing at it', 1.8, 0.93], [6, 'walked into', 3, 1.6], [10.9, 'run into', 4.2, 2.3]]) for (const fps of F) {
  P = body(room([WALL]), X - (v0 ? 1.2 : 0), 3, 60, { yaw: -Math.PI / 2, v: [v0, 2, 0] }); let o = null, x0 = 0, y0 = 0, mx = 0;
  play(P, 1.6, fps, (t, q) => { if (o === null && heard.length) { o = -q.vel.x; x0 = q.pos.x; y0 = q.pos.y; } if (o !== null) { if (q.pos.y < y0) return { stop: true }; mx = Math.max(mx, x0 - q.pos.x); } return { press: o === null && X - q.pos.x < 0.02 ? ['jump'] : [], down: v0 > 7 && o === null ? ['forward'] : [] }; });
  check(o !== null && near(o, out, 0.35) && near(mx, far, 0.3), `${fps} fps: ${name}: off it at ${(o || 0).toFixed(1)} m/s, ${mx.toFixed(1)} m away before you are back at that height`);
}
for (const fps of F) { // (forward held all the while: off the wall all the same, then back to it)
  P = body(room([WALL]), X - 1.2, 3, 60, { yaw: -Math.PI / 2, v: [10.9, 2, 0] }); let mx = 0; play(P, 0.8, fps, (t, q) => { if (heard.length) mx = Math.max(mx, X - q.pos.x); return { press: !heard.length && X - q.pos.x < 0.02 ? ['jump'] : [], down: ['forward'] }; });
  check(mx > 0.5 && mx < 1.1, `${fps} fps: forward held: ${mx.toFixed(2)} m off it`);
}

console.log('-- not a wall');
check(hop(room([Object.assign(WALL.slice(), { 6: { ghost: true } })]), X, 3) === 0, 'the walls of the sky over a rim');
check(hop(room([[60, 0, 0, 62, 3.3, 120]]), X, 3) === 0, 'something no higher than a step at the feet');
check(hop(room([[60, 3.9, 0, 62, 9, 120]]), X, 3) === 0, 'something over the knees only');
G.Strata.ladders = [1]; check(hop(room([WALL]), X, 3) === 0, 'at a ladder: up it, not off the wall behind it'); G.Strata.ladders = [];
{ const w = room([]); P = body(w, 0.36, 3, 60); play(P, 0.1, 60, (t, p, i) => (i === 1 ? { press: ['jump'] } : {})); check(!heard.length, 'the edge of the map'); }

console.log('-- the ledge, the floor');
const LEDGE = [[60, 0, 0, 64, 4.4, 120]], toWall = -Math.PI / 2; // (facing +x: the ledge's top 1.4 m over the feet)
P = body(room(LEDGE), X, 3, 60, { yaw: toWall }); play(P, 0.6, 60, (t, p, i) => (i < 1 ? {} : i === 1 ? { press: ['jump'], down: ['forward'] } : { down: ['jump', 'forward'] })); check(!heard.length && P.pos.y > 4.3 && P.pos.x > 60, 'forward and the press held: up onto the ledge');
P = body(room([[60, 0, 0, 64, 5.2, 120]]), X, 3, 60, { yaw: toWall, v: [0, 5, 0] }); play(P, 0.8, 60, (t, p, i) => (i < 1 ? {} : i === 1 ? { press: ['jump'], down: ['forward'] } : { down: ['jump', 'forward'] })); check(!heard.length && P.pos.y > 5.1 && P.pos.x > 60, 'a ledge the rise will reach: waited for, then climbed');
P = body(room([WALL]), X, 3, 60, { yaw: toWall }); play(P, 0.2, 60, (t, p, i) => (i < 1 ? {} : i === 1 ? { press: ['jump'], down: ['forward'] } : { down: ['jump', 'forward'] })); check(heard.length === 1, 'a wall too high to climb: off it, forward held or not');
P = body(room([WALL]), X, 0.5, 60, { v: [0, -5, -6] }); play(P, 0.3, 60, (t, p, i) => (i === 0 ? { press: ['jump'] } : {})); check(!heard.length && jumps.length === 1 && !jumps[0].air, 'just over the floor: the press is kept for the jump off it');

console.log('-- エアストレイフ');
for (const fps of F) {
  P = body(room([]), 60, 40, 60, { v: [0, 0, -10] }); const h0 = head(P); let lo = 99, hi = 0;
  play(P, 0.5, fps, (t, p, i) => { if (i) { lo = Math.min(lo, hs(p)); hi = Math.max(hi, hs(p)); } return { down: ['right'], turn: 180 / fps }; });
  const d = turnOf(h0, head(P)); check(d < -88 && d > -135 && lo > 9.98 && near(hi, 11.5, 0.15), `${fps} fps: D and 90 degrees to the right in 0.5 s: the flight turned ${(-d).toFixed(0)}, at ${lo.toFixed(2)} - ${hi.toFixed(2)} m/s`);
}
P = body(room([]), 60, 40, 60, { v: [0, 0, -14] }); { const h0 = head(P); play(P, 0.5, 60, () => ({ down: ['left'], turn: -3 })); const d = turnOf(h0, head(P)); check(d > 88 && d < 135 && near(hs(P), 15, 0.05), `A to the left at 14 m/s: turned ${d.toFixed(0)}, ${hs(P).toFixed(2)} m/s: no faster than 15`); }
P = body(room([]), 60, 40, 60, { v: [0, 0, -18] }); play(P, 0.5, 60, () => ({ down: ['left'], turn: -3 })); check(near(hs(P), 18, 0.05), `faster than that already: still ${hs(P).toFixed(2)} m/s`);
P = body(room([]), 60, 40, 60, { v: [0, 0, -10.9] }); play(P, 0.5, 60, () => ({ down: ['forward'] })); check(near(hs(P), 10.9, 0.05), `straight on: ${hs(P).toFixed(2)} m/s, no gain`);
for (const fps of F) { // (from side to side, hop after hop, a jump pressed as the feet come down: what was gained is kept; let go of, it is gone)
  P = body(room([]), 60, 0.01, 60, { v: [0, 0, -10.9] }); P.grounded = true; const at_ = []; play(P, 2.2, fps, (t, q, i) => { if (q.grounded) at_.push(hs(q)); const s = Math.floor(t / 0.25) % 2; return { press: q.grounded || i % 4 === 0 ? ['jump'] : [], down: [s ? 'left' : 'right'], turn: (s ? -1 : 1) * 180 / fps }; });
  check(at_.length >= 3 && at_[1] > 12.3 && at_[2] > 14.3 && at_[at_.length - 1] < 15.05, `${fps} fps: side to side, hop after hop: ${at_.map((v) => v.toFixed(1)).join(', ')} m/s`);
  play(P, 1.4, fps, () => ({ down: ['forward'] })); check(P.grounded && hs(P) < 11, `${fps} fps: the feet down and running: ${hs(P).toFixed(1)} m/s`);
}
P = body(room([]), 60, 40, 60, { v: [0, 0, -14] }); { const h0 = head(P); play(P, 0.1, 60, () => ({ down: ['right'], turn: 12 })); const d = -turnOf(h0, head(P)); check(d > 60 && d < 90, `the view at 720 degrees a second: the flight turned ${d.toFixed(0)} in 0.1 s`); }
P = body(room([]), 60, 40, 60, { v: [0, 0, -14] }); { const h0 = head(P); play(P, 0.5, 60, () => ({ turn: 3 })); check(near(turnOf(h0, head(P)), 0, 0.5), 'the view alone turns nothing'); }
P = body(room([]), 60, 40, 60, { v: [0, 0, -14] }); { const h0 = head(P), P2 = 0; play(P, 0.2, 60, () => ({ down: ['left'], turn: 3 })); const a = turnOf(h0, head(P)); check(a > 0, `A with the view to the right: only the legs' own push (${a.toFixed(0)} to the left)`); }
P = body(room([]), 60, 40, 60, { v: [8, 0, 0] }); play(P, 0.2, 60, () => ({ down: ['left'], turn: -0.5 })); check(P.vel.x < 5, `A against a flight to the right: it brakes (${P.vel.x.toFixed(1)} of 8 m/s)`);

console.log('-- タップストレイフ');
const tap = (yaw, n, fps) => { const q = body(room([]), 60, 40, 60, { v: [0, 0, -12], yaw: -yaw / DEG }), h0 = head(q); let k = 0; play(q, 0.2, fps || 60, (t, p, i) => (i % 4 === 1 && k < n ? (k++, { press: ['forward'] }) : {})); return [-turnOf(h0, head(q)), hs(q)]; };
for (const fps of F) { const [d, v] = tap(60, 1, fps); check(d > 58 && d < 64 && v > 10.4, `${fps} fps: looking 60 degrees to the right, W: turned ${d.toFixed(0)}, ${v.toFixed(1)} m/s`); }
{ const [d, v] = tap(170, 1); check(d > 85 && d < 100 && v > 9, `170 degrees round: a quarter turn and what the legs add (${d.toFixed(0)}), ${v.toFixed(1)} m/s`); }
{ const [d] = tap(170, 2); check(d > 165 && d < 175, `pressed twice: all of it (${d.toFixed(0)})`); }
P = body(room([]), 60, 40, 60, { v: [0, 0, -12], yaw: -1 }); { const h0 = head(P); play(P, 0.1, 60, () => ({ down: ['forward'] })); check(-turnOf(h0, head(P)) < 14, 'held, not pressed: the ordinary air control'); }
P = body(room([]), 60, 0, 60, { v: [0, 0, -7], yaw: -1 }); P.grounded = true; { play(P, 1 / 60, 60, () => ({ press: ['forward'] })); check(-turnOf(180, head(P)) < 20, 'on the ground: nothing but walking'); }

console.log(fails.length ? `\n${fails.length} failed` : '\nall fine'); process.exit(fails.length ? 1 : 0);
