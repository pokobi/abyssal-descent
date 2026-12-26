'use strict';
// The bot of the whole-run tests (runbot.js) on ground its ways do not lead on from: the low block of the great pillars, the void to the north
// where its goal lies, a block a metre higher beside it from which there is a way on. (Until 2026-12-26 it walked straight at the goal and off
// the edge again and again, and the run stood still.) The bot's own code, a body that walks, jumps and falls by the world's moveBox. No browser
//   node tests/coop/runbot_check.js            (exit code 0 = all fine; BOT=<file>: another runbot.js)
const fs = require('fs'), vm = require('vm'), path = require('path');
const JS = path.join(__dirname, '..', '..', 'js'), src = (f) => fs.readFileSync(path.join(JS, f), 'utf8').replace(/\r/g, '');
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

// four blocks in the void, the nav as the foes have it (up to 0.6 m a step, down any drop), and the rest of the world the bot asks
const BOT = process.env.BOT || path.join(__dirname, 'runbot.js'), W = 60, D = 60, w = Object.create(World.prototype);
Object.assign(w, { W, D, colliders: [], hash: new Map(), stamp: 0, pp: false, ladders: [], interactables: [], triggers: [], exits: [] });
const blocks = [[20, 30, 28, 38, 1.05], [28, 26, 36, 38, 2.05], [28, 2, 34, 26, 1.8], [18, 2, 28, 12, 1.6]]; // low block; high block; the way north; the gate's ground
for (const [x0, z0, x1, z1, y] of blocks) w.addCollider(x0, -30, z0, x1, y, z1);
const N = W * D; w.nf = new Float32Array(N).fill(-100); w.nb = new Uint8Array(N).fill(1); w.reachMask = new Uint8Array(N); w.ndist = new Float32Array(N).fill(Infinity);
for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) for (const [x0, z0, x1, z1, y] of blocks) if (x >= x0 && x < x1 && z >= z0 && z < z1) { const k = z * W + x; w.nf[k] = y; w.nb[k] = 0; w.reachMask[k] = 1; }
w.navIdx = (x, z) => { const i = Math.floor(x), j = Math.floor(z); return i < 0 || j < 0 || i >= W || j >= D ? -1 : j * W + i; };
w.updateFlow = function (tx, tz) { const d = this.ndist, g = this.navIdx(tx, tz), Q = [g]; d[g] = 0; for (let h = 0; h < Q.length; h++) { const c = Q[h]; for (const k of [c + 1, c - 1, c + W, c - W]) if (k >= 0 && k < N && !this.nb[k] && d[k] === Infinity && this.nf[c] - this.nf[k] <= 0.6) { d[k] = d[c] + 1; Q.push(k); } } };
w.flowDir = function (x, z, o, y, d) { const c = this.navIdx(x, z); if (c < 0 || d[c] === Infinity) return null; o.x = o.z = 0; let b = d[c]; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = c + j * W + i; if (k >= 0 && k < N && d[k] < b) { b = d[k]; o.x = i; o.z = j; } } return o; };
w.floorBelow = function (x, y, z) { let b = -100; for (const c of this.colliders) if (x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1 && c.y1 <= y && c.y1 > b) b = c.y1; return b; };
function go(X0, Z0) {
  const ex = { open: true, type: 'combat', idx: 0, x: 22 }; w.exits = [ex]; w.triggers = [{ kind: 'exit', exit: ex, x0: 20, x1: 24, z0: 0, z1: 3 }]; w.arenaCenter = V(30, 0, 30);
  let T = 0, tick = null; const keys = {}, timers = [];
  const P = { pos: V(X0, 1.05, Z0), vel: V(), yaw: 0, pitch: 0, hw: 0.35, height: 1.8, grounded: true, dead: false, swimming: false, eyePos: () => P.pos };
  const GAME = { game: { area: 19, stage: 'combat', time: 0, state: 'playing', areaCleared: true, run: {}, seed: 1 }, player: P, world: w, input: { keys }, enemies: { list: [] }, bosses: {}, Rift: {} };
  const win = { G: GAME, dispatchEvent: (e) => { keys[e.code] = e.type === 'keydown'; } };
  const bx = { window: win, G: GAME, THREE: { Vector3: V3 }, KeyboardEvent: class { constructor(t, o) { this.type = t; this.code = o.code; } }, performance: { now: () => T * 1000 }, requestAnimationFrame() {}, setInterval: (f) => { tick = f; }, setTimeout: (f, ms) => timers.push([T + ms / 1000, f]), document: { getElementById: () => null, querySelectorAll: () => [] }, console };
  vm.createContext(bx); vm.runInContext(fs.readFileSync(BOT, 'utf8'), bx);
  const RB = win.__rb; RB.start({ use: 0, chests: 0 });
  let falls = 0, got = 0; const dt = 1 / 60;
  for (; T < 60 && !got; T += dt) {
    GAME.game.time = T; for (let i = timers.length - 1; i >= 0; i--) if (timers[i][0] <= T) timers.splice(i, 1)[0][1]();
    tick(); const sp = keys.KeyW ? (keys.ShiftLeft ? 9 : 5.5) : 0; P.vel.x = -Math.sin(P.yaw) * sp; P.vel.z = -Math.cos(P.yaw) * sp; if (keys.Space && P.grounded) { P.vel.y = 7.2; P.grounded = false; } P.vel.y -= 18 * dt;
    let ld = false; for (let i = 0; i < 2; i++) ld = w.moveBox(P.pos, P.vel, dt / 2, P.hw, P.height, { canStep: P.grounded, stepH: 0.5 }).landed || ld; P.grounded = ld;
    if (P.pos.y < -20) { falls++; P.pos.set(X0, 1.1, Z0); P.vel.set(0, 0, 0); }
    if (P.pos.z < 3 && P.pos.y > 1) got = T;
  }
  return { got, falls, log: RB.log.slice(-3).join(' | ') };
}
for (const [x, z] of [[20.4, 34.77], [23.13, 30.4], [24, 35], [25.9, 32.2], [27.3, 37.5]]) { const r = go(x, z); check(!!r.got && r.got < 20, `set down at ${x}, ${z}: ` + (r.got ? `at the gate after ${r.got.toFixed(1)} s` : 'not there after 60 s') + `, ${r.falls} fall(s)` + (r.got ? '' : ' - ' + r.log)); }
console.log(fails.length ? `\nRUNBOT CHECK FAILED (${fails.length})` : '\nRUNBOT CHECK PASSED');
process.exit(fails.length ? 1 : 0);
