'use strict';
// The net under a run that stands still (js/unstuck.js), each of its clocks by itself: what it answers to, how long it waits, that it acts
// once - and everything near to it in ordinary play that it must let be. No browser, a stand-in for the game (a second).
// Whole runs with it on, and never at work: tests/run_solo_test.js, tests/coop/run_test.js. In a real shared game: tests/coop/unstuck_test.js
//   node tests/unstuck_check.js            (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'js', 'unstuck.js'), 'utf8');
const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
class V3 { constructor(x, y, z) { this.set(x || 0, y || 0, z || 0); } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } clone() { return new V3(this.x, this.y, this.z); } copy(o) { return this.set(o.x, o.y, o.z); } setY(y) { this.y = y; return this; } }
const at = (x, z, y) => new V3(x, y || 0, z);

// a game standing in a cleared or a fought area. did: what the net asked of it
function game(o) {
  const did = [], notes = [];
  const gate = (i, open) => ({ kind: 'exit', x0: i * 10, x1: i * 10 + 4, z0: 0, z1: 3, exit: { idx: i, open, type: ['combat', 'elite', 'shop'][i] } });
  const w = Object.assign({ triggers: [gate(0, true), gate(1, true)], spawn: at(5, 60), arenaCenter: at(20, 20), los: () => false, nf: new Float32Array(400).fill(0), nb: new Uint8Array(400), reachMask: new Uint8Array(400).fill(0), navIdx: (x, z) => (x < 0 || z < 0 || x >= 20 || z >= 20 ? -1 : Math.floor(z) * 20 + Math.floor(x)), field: 'test' }, o.w);
  if (o.shut) w.triggers.forEach((t) => { t.exit.open = false; });
  w.exits = o.noExits ? [] : w.triggers.map((t) => t.exit);
  const P = { pos: at(5, 50), vel: at(0, 0), lastSafe: at(5, 50), dead: false };
  const g = Object.assign({ boonAway: () => (g.away ? [{}] : []), boonAside: (rp) => !!g.away && rp === g.rewardPending, area: 5, stage: 'combat', state: 'playing', run: {}, areaCleared: false, hallSpot: () => { did.push('in'); return at(20, 56); }, engage: () => { did.push('engage'); g.bossEngaged = true; G.bosses.list = [{ id: 'g', dead: false }]; }, onBossDefeated: (b) => { did.push('fell ' + b.id); if (!o.deaf) g.areaCleared = true; }, clearArea: (q) => { did.push('clear' + (q && q.boss ? ' boss' : '')); g.areaCleared = true; }, giveReward: () => { did.push('boon'); if (!o.deaf) g.rewardPending = null; }, enterArea: (n, k) => did.push('enter ' + n + ' ' + k) }, o.g);
  const G = { game: g, player: P, world: w, sfx: {}, Perf: { note: (s) => notes.push(s) }, Run: { isLast: (n) => n === 21 },
    Areas: { openGates: () => { did.push('gates'); if (!o.deaf) w.exits.forEach((e) => { e.open = true; }); } }, Hunt: { plan: null }, enemies: { list: [] },
    combat: { killEnemy: (e, i) => { did.push('kill ' + e.id + ' ' + i.src + (e.noReward ? ' unpaid' : '')); e.alive = false; } },
    bosses: { list: [], all: () => G.bosses.list, clear: () => { G.bosses.list = []; }, startArea: () => { did.push('guardian'); G.bosses.list = [{ id: 'g', dead: false }]; } }, Rift: { t: null, target: () => G.Rift.t, open: () => { did.push('rift'); G.Rift.t = {}; } } };
  const ctx = { G, THREE: { Vector3: V3 }, document: { getElementById: (id) => (id === 'fade' ? { classList: { add() {}, remove() {} } } : null) }, console: { warn() {}, error: console.error }, setTimeout: (f) => f(), Math, Number, Promise };
  vm.createContext(ctx); vm.runInContext(SRC, ctx);
  const run = (s, each) => { for (let t = 0; t < s - 1e-6; t += 0.05) { if (each) each(t); G.Unstuck.tick(0.05); } return did.length; };
  return { G, g, w, P, did, notes, run, US: G.Unstuck };
}
const foe = (id, x, z, o) => Object.assign({ id, alive: true, hp: 100, pos: at(x, z), def: { id: 'x' } }, o);
// (n s and nothing done; then done by m s, exactly once however long it goes on)
const quiet = (S, s, what, each) => { S.run(s, each); check(!S.did.length && !S.notes.length, what + (S.did.length ? ': did ' + S.did : '')); };
const acts = (S, before, by, want, what) => {
  S.run(before); const early = S.did.length; S.run(by - before); const d = S.did.slice(); S.run(120);
  check(!early && d.join() === want && S.did.join() === want && S.notes.length === 1, `${what} (${want}) - ${early ? 'too early' : S.did.join() || 'nothing done'}, ${S.notes.length} line(s) in the report`);
};
let S;
console.log('-- the gates of a cleared area');
S = game({ g: { areaCleared: true }, shut: true }); acts(S, 9.8, 10.3, 'gates', 'none of them open for 10 s: opened');
S = game({ g: { areaCleared: true }, shut: true }); quiet(S, 60, 'they open after a moment, as ever: let be', (t) => { if (t > 4) S.w.exits[0].open = true; });
S = game({ g: { areaCleared: false }, shut: true }); quiet(S, 200, 'not cleared: shut gates are as they should be');
S = game({ g: { areaCleared: true, area: 21, stage: 'boss', bossEngaged: true }, shut: true }); S.G.Rift.t = {}; quiet(S, 200, 'the last guardian\'s hall has no gate to open');
S = game({ g: { areaCleared: true }, noExits: true }); quiet(S, 200, 'an area without gates: let be');
S = game({ g: { areaCleared: true } }); S.P.pos = at(12, 1); acts(S, 9.8, 10.3, 'enter 6 elite', 'one alone in an open gate for 10 s: through it');
S = game({ g: { areaCleared: true } }); S.P.pos = at(12, 5); quiet(S, 200, 'before the gate, not in it: let be');
S = game({ g: { areaCleared: true } }); S.P.pos = at(12, 1); quiet(S, 200, 'in and out of the gate: let be', (t) => { S.P.pos = Math.floor(t) % 9 === 8 ? at(12, 9) : at(12, 1); });
S = game({ g: { areaCleared: true } }); S.P.pos = at(12, 1); S.G.Tome = { mustPick: () => true }; quiet(S, 200, 'kept back at the gate, a scroll of one\'s own still lying here: let be');
S = game({ g: { areaCleared: true, away: true } }); S.P.pos = at(12, 1); quiet(S, 200, 'kept back at the gate, a boon\'s cards put aside: let be');
const three = (S, L) => { S.US.standing = () => L; S.US.pass = (k) => { S.did.push('pass ' + k); S.g.areaCleared = false; }; S.US.openHall = () => { S.did.push('hall'); S.w.hallShut = false; }; };
S = game({ g: { areaCleared: true } }); three(S, [{ pos: at(1, 1) }, { pos: at(2, 1) }, { pos: at(3, 2) }]); acts(S, 9.8, 10.3, 'pass combat', 'all three in the same gate for 10 s: through it');
S = game({ g: { areaCleared: true } }); three(S, [{ pos: at(1, 1) }, { pos: at(2, 1) }, { pos: at(12, 1) }]); quiet(S, 200, 'one of three in another gate: waited for');
S = game({ g: { areaCleared: true } }); three(S, [{ pos: at(1, 1) }, { pos: at(2, 1), busy: true }]); quiet(S, 200, 'one still choosing: waited for');
S = game({ g: { areaCleared: true } }); three(S, [{ pos: at(1, 1) }, { pos: at(2, 30) }]); quiet(S, 200, 'one still on the way: waited for');
S = game({ g: { areaCleared: true } }); three(S, []); quiet(S, 200, 'everyone down: let be');
for (const k of ['transitioning', '_warming', 'won', 'bout']) { S = game({ g: { areaCleared: true, [k]: true }, shut: true }); quiet(S, 200, `not while ${k}`); }
S = game({ g: { areaCleared: true, run: { lobby: true } }, shut: true }); quiet(S, 200, 'not in the hall of descent');
S = game({ g: { areaCleared: true }, shut: true }); S.US.auth = () => false; quiet(S, 200, 'a guest leaves it to the host');
S = game({ g: { areaCleared: true }, shut: true }); quiet(S, 9.5, 'a new area begins its clocks anew (1)'); S.G.world = Object.assign({}, S.w); quiet(S, 9.5, 'a new area begins its clocks anew (2)');

for (const st of ['buff', 'inv']) { S = game({ g: { areaCleared: true, state: st } }); S.P.pos = at(12, 1); quiet(S, 200, `alone in the gate, ${st === 'buff' ? 'a boon to choose' : 'the bag open'}: let be`); }
S = game({ g: { areaCleared: true, state: 'inv' } }); S.P.pos = at(12, 1); S.run(100); S.g.state = 'playing'; quiet(S, 9.5, 'and its clock begins as the bag is shut');
S = game({ g: { areaCleared: true }, shut: true }); S.w.quiet = true; quiet(S, 200, 'a room made for a bout against the machine: left alone');

console.log('-- the guardian\'s hall');
const road = { g: { stage: 'boss', area: 14 }, w: { bossGate: { x: 20, z1: 60 }, arenaD: 60, hallShut: true } };
S = game(road); three(S, [{ pos: at(20, 63) }, { pos: at(22, 66) }]); acts(S, 9.8, 10.3, 'hall', 'everyone before the shut door for 10 s: opened');
S = game(road); three(S, [{ pos: at(20, 63) }, { pos: at(22, 80) }]); quiet(S, 200, 'one still on the road: waited for');
S = game(road); three(S, [{ pos: at(20, 63) }, { pos: at(22, 66), busy: true }]); quiet(S, 200, 'one of those before the door still choosing: waited for');
S = game(road); three(S, [{ pos: at(20, 63) }]); S.w.hallShut = false; quiet(S, 200, 'the door is open already: let be');
S = game(road); S.w.hallShut = false; three(S, [{ pos: at(20, 40) }, { pos: at(22, 50) }]); acts(S, 9.8, 10.3, 'engage', 'everyone past the door for 10 s and no fight: begun');
S = game(road); S.w.hallShut = false; three(S, [{ pos: at(20, 40) }, { pos: at(22, 62) }]); quiet(S, 200, 'one not in yet: let be');

const shut = (m, w) => ({ g: Object.assign({ stage: 'boss', area: 14, bossEngaged: true }, m), w: Object.assign({ bossGate: { x: 20, z0: 60, z1: 63 }, arenaD: 60 }, w), noExits: true });
const out = (z, m, w) => { const S = game(shut(m, w)); S.G.bosses.list = [{ id: 'g', dead: false }]; S.G.Rift.t = {}; S.P.pos = at(20, z); return S; };
S = out(64); acts(S, 9.8, 10.3, 'in', 'the fight on, one up and out on the road for 10 s: brought in'); check(S.P.pos.z === 56 && S.P.lastSafe.z === 56, 'and stands in the hall, the place to come back to with it');
S = out(64.65, { area: 21, areaCleared: true }, { bossGate: { x: 20, z0: 76, z1: 79 }, arenaD: 76, ledgeZ: 64 }); acts(S, 9.8, 10.3, 'in', 'the last guardian down, one still on the ledge behind the wall of light: brought in, to the rift');
S = out(64); S.US.auth = () => false; acts(S, 9.8, 10.3, 'in', 'each page its own: a guest\'s too');
S = out(58); quiet(S, 300, 'in the hall by its door: let be');
S = out(62, {}, { bossGate: { x: 20, z0: 76, z1: 79 }, arenaD: 76, ledgeZ: 64 }); quiet(S, 300, 'on the last field\'s tiles by the wall: let be');
S = out(64); quiet(S, 300, 'out there for a moment, brought along with the others: let be', (t) => { if (t > 8) S.P.pos = at(20, 50); });
S = out(64); S.P.dead = true; quiet(S, 300, 'one who lies there: nothing of its own');
S = out(64, { bossEngaged: false }); three(S, [{ pos: at(20, 100) }]); quiet(S, 300, 'the fight not begun: let be');
S = out(64, { bout: {} }); quiet(S, 300, 'a bout between players: let be');

// Where a fall from the last field ends (fieldgen.js w.fallSpotAt, bosses6.js BS.terrain): never behind the wall of light once it stands. (JSDIR=<dir>:
// another copy's js/; one of before 2026-12-26 fails here)
console.log('-- a fall from the last field');
{
  const any = () => { const f = function () {}, p = new Proxy(f, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'prototype' ? t.prototype : p), set: () => true, apply: () => p, construct: () => p }); return p; };
  const JS = process.env.JSDIR || path.join(__dirname, '..', 'js'), stub = any(), V = (x, y, z) => new V3(x, y, z);
  const G = { bosses: { h: stub, register: stub }, game: { time: 0, bossEngaged: false }, U: new Proxy({ V }, { get: (t, k) => t[k] || stub }), world: null, player: { pos: V() }, fx: stub, sfx: stub, ui: stub, Tex: stub, Props: stub };
  const ctx = { G, THREE: stub, window: {}, document: stub, console, performance, Math, setTimeout }; vm.createContext(ctx);
  let T = null; try { vm.runInContext(fs.readFileSync(path.join(JS, 'bosses6.js'), 'utf8'), ctx); } catch (e) { /* (what comes after the terrain wants more of the game) */ } T = G.bosses.terrain;
  const w = G.world = { ledgeZ: 64, tiles: [], fallSpot: V(38, 0.1, 72) };
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) w.tiles.push({ i, j, cx: 14 + i * 8, cz: 12 + j * 8, state: 'up', dy: 0, mesh: { visible: true, position: V(0, -0.5, 0), rotation: V(), material: { emissive: { setRGB() {} } } }, col: { alive: true } });
  const spot = vm.runInContext('((w, V) => ' + /w\.fallSpotAt = (.*);\r?\n/.exec(fs.readFileSync(path.join(JS, 'fieldgen.js'), 'utf8'))[1] + ')', ctx)(w, V), at0 = V(39, -24, 41);
  const all = (st, but) => w.tiles.forEach((t, k) => { t.state = k === but ? 'up' : st; t.col.alive = t.state === 'up'; t.mesh.visible = t.state === 'up'; });
  check(spot(at0).z === 72, 'before the fight: back on the ledge');
  G.game.bossEngaged = true; w.ledgeWall = {};
  let p = spot(at0); check(p.x === 38 && p.z === 44, 'the fight on: the nearest tile (' + [p.x, p.z] + ')');
  all('down', 3); p = spot(at0); check(p.x === 38 && p.z === 12, 'one tile left, the farthest: there (' + [p.x, p.z] + ')');
  all('down'); p = spot(at0); const t = w.tiles.find((q) => q.cx === p.x && q.cz === p.z);
  check(p.z < 63.5 && !!t && t.state === 'up' && t.col.alive && t.mesh.visible, 'not one whole: on this side of the wall all the same, the nearest given back to stand on (' + [p.x, p.z] + ')');
  check(w.tiles.filter((q) => q.state === 'up').length === 1, 'and only that one');
}

console.log('-- foes nobody can get at');
const hunt = (k, more) => ({ g: { objective: Object.assign({ kind: k, wave: 2, waves: [1, 2] }, more) } });
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 3, 3), foe('b', -5, 3)]; acts(S, 59.5, 61.5, 'kill a clear unpaid,kill b clear unpaid', 'two nobody can get at for 60 s: gone, unpaid');
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 3, 3), foe('b', 8, 8)]; S.w.reachMask[8 * 20 + 8] = 1; quiet(S, 300, 'one of the two on ground there is a way to: let be, however long');
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 3, 3)]; S.w.los = () => true; quiet(S, 300, 'one that is seen: let be');
for (const ph of ['call', 'fight']) { S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 3, 3)]; S.G.Shrine = { st: { w: S.w, phase: ph } }; quiet(S, 300, `the shrine's trial under way (${ph}), the area's foes beyond its veil: let be`); }
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 3, 3)]; S.G.Shrine = { st: { w: S.w, phase: 'won' } }; acts(S, 59.5, 61.5, 'kill a clear unpaid', 'the trial over and still nobody can get at it: gone');
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 3, 3, { burrowed: true })]; S.w.los = () => true; acts(S, 59.5, 61.5, 'kill a clear unpaid', 'one under ground nobody can come to, in the line of sight or not: gone');
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 8, 8, { burrowed: true })]; S.w.reachMask[8 * 20 + 8] = 1; quiet(S, 300, 'one under ground there is a way to: let be');
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 3, 3)]; quiet(S, 300, 'one that is hit now and then: let be', (t) => { if (Math.floor(t) % 50 === 49) S.G.enemies.list[0].hp -= 0.02; });
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 3, 3, { ignoreCount: true }), foe('b', 3, 3, { ally: true }), foe('c', 3, 3, { boss: true })]; quiet(S, 300, 'those the area does not wait for: let be');
S = game(hunt('exterminate')); quiet(S, 300, 'nobody there (between two waves): let be');
S = game(hunt('hunt')); S.G.enemies.list = [foe('a', 3, 3, { marked: true }), foe('b', 8, 8)]; S.w.reachMask[8 * 20 + 8] = 1; acts(S, 59.5, 61.5, 'kill a clear unpaid', 'the hunt: a marked one out of reach goes, though another is about');
S = game(hunt('elite')); const el = { def: { id: 'e' }, pos: at(3, 3), hp: 50, dead: false, kill() { S.did.push('elite down'); this.dead = true; } }; S.G.Hunt.plan = { w: S.w, list: [{ down: false, b: el }] }; acts(S, 59.5, 61.5, 'elite down', 'an elite out of reach for 60 s');
const gone = (down) => { const S = game(hunt('elite', { placed: 2, down })); S.G.Hunt.plan = { w: S.w, done: true, list: [{ down: true }, { down: down > 1, b: { dead: true } }] }; return S; };
S = gone(1); S.run(18); { const e = S.g.objective.down; S.run(4); check(e === 1 && S.g.objective.down === 2 && S.notes.length === 1, 'two elites gone, one of them not counted, for 20 s: both are'); }
S = gone(2); quiet(S, 300, 'both counted: let be');
// (one whose own frame fails: enemies.js _bad, how many in a row)
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 8, 8, { burrowed: true, _bad: 0 })]; S.w.reachMask[8 * 20 + 8] = 1; { const each = () => { S.G.enemies.list[0]._bad++; }; S.run(59, each); const n = S.did.length; S.run(6, each); check(!n && S.did.join() === 'kill a clear unpaid' && S.notes.length === 1, 'one that fails every frame, under ground there is a way to: gone after 60 s'); }
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 8, 8, { _bad: 900 })]; S.w.los = () => true; S.w.reachMask[8 * 20 + 8] = 1; quiet(S, 300, 'one that fails, struck now and then: let be', (t) => { if (Math.floor(t) % 50 === 49) S.G.enemies.list[0].hp -= 0.02; });
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 8, 8, { _bad: 900 }), foe('b', 9, 9)]; S.w.reachMask[9 * 20 + 9] = 1; quiet(S, 300, 'one that fails, another still to be fought: let be');
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 8, 8, { _bad: 20 })]; S.w.los = () => true; quiet(S, 300, 'one that failed for a moment: let be');
S = game(hunt('defend')); S.G.enemies.list = [foe('a', 3, 3)]; quiet(S, 300, 'a defence goes by its own time: let be');

console.log('-- the guardian\'s fall');
const fight = (m) => ({ g: Object.assign({ stage: 'boss', area: 14, bossEngaged: true }, m), noExits: true });
S = game(fight()); S.G.bosses.list = [{ id: 'g1', dead: false }]; S.run(1); S.G.bosses.list[0].dead = true; acts(S, 19.5, 20.5, 'fell g1', 'down for 20 s and nothing came of it: its fall');
S = game(fight()); S.G.bosses.list = [{ id: 'g1', dead: true }]; { let t0 = 0; const end = () => { t0 += 0.05; const b = S.G.bosses.list[0]; if (t0 > 26 && b) { S.G.bosses.list = []; S.g.onBossDefeated(b); } }; S.run(60, end); check(S.did.join() === 'fell g1', 'its own end would have come at 26 s: paid once all the same (' + S.did.join() + ')'); }
S = Object.assign(game(Object.assign(fight(), { deaf: true }))); S.G.bosses.list = [{ id: 'g1', dead: true }]; S.run(120); check(S.did.join() === 'fell g1,clear boss' && S.notes.length === 2, 'its fall played out and the area not cleared by it: cleared, the fall not played again (' + S.did.join() + ')');
S = game(fight()); S.G.bosses.list = [{ id: 'g1', dead: true }, { id: 'g2', dead: false }]; quiet(S, 300, 'one of two still up: let be');
S = game(fight()); S.G.bosses.list = [{ id: 'g1', dead: false }]; quiet(S, 900, 'a long fight: let be');
S = game(fight()); S.G.bosses.list = [{ id: 'g1', dead: false, hp: 9, _bad: 900 }]; acts(S, 79.5, 80.7, 'fell g1', 'one that fails every frame and is not struck for 60 s: its fall');
S = game(fight()); S.G.bosses.list = [{ id: 'g1', dead: false, hp: 900, _bad: 900 }]; quiet(S, 300, 'one that fails, struck now and then: let be', (t) => { if (Math.floor(t) % 50 === 49) S.G.bosses.list[0].hp -= 0.02; });
S = game(fight({ bossStartT: 1 })); quiet(S, 60, 'it is on its way in: let be');
S = game(fight()); acts(S, 19.5, 20.5, 'guardian', 'no guardian came for 20 s: called again');
S = game(fight({ area: 21, areaCleared: true })); acts(S, 19.5, 20.5, 'rift', 'the last one down for 20 s and no rift: opened');
S = game(fight({ area: 21, areaCleared: true })); S.G.Rift.t = {}; quiet(S, 300, 'the rift is there and nobody goes in: let be');

console.log('-- a boon owed');
S = game({ g: { areaCleared: true, away: true, rewardPending: { reward: 'buff' } } }); quiet(S, 200, 'its cards put aside by hand: not brought up');
S = game({ g: { rewardPending: {} } }); acts(S, 19.5, 20.5, 'boon', 'its screen not up for 20 s: brought up');
S = game({ g: { rewardPending: {} } }); S.US.auth = () => false; acts(S, 19.5, 20.5, 'boon', 'each page its own: a guest\'s too');
S = game({ g: { rewardPending: {} } }); S.P.dead = true; quiet(S, 300, 'not of one who is down');
S = game({ g: { rewardPending: {}, state: 'buff' } }); quiet(S, 300, 'its screen up and nothing chosen yet: let be');
// ---- the ground plan as things come and go on it (js/world.js, the game's own: buildNav, navPatch, reachOpen, waysFrom). A hall as the
// ossuary's: a floor, a terrace along one wall with a face nobody climbs, stairs to it, a vault whose top is a floor to the plan. (WORLD=<file>:
// another world.js in its place; one of before 2026-12-25 fails here)
console.log('-- a floor that is another one for a while');
const World = (() => {
  const any = () => { const f = function () {}, p = new Proxy(f, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'prototype' ? t.prototype : k in t && typeof k === 'symbol' ? t[k] : p), set: () => true, apply: () => p, construct: () => p }); return p; };
  const stub = any(), G = { Tex: { materials: () => stub }, GFX: stub, U: stub, Run: null }, ctx = { G, THREE: stub, window: {}, document: stub, console, performance, Math, setTimeout };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(process.env.WORLD || path.join(__dirname, '..', 'js', 'world.js'), 'utf8'), ctx); return G.World;
})();
const HALLS = [['two layers', 2], ['one layer', 1]];
const hall = (L) => {
  const w = new World(30, 40, 'test'), box = (x0, y0, z0, x1, y1, z1, o) => Object.assign(w.addCollider(x0, y0, z0, x1, y1, z1, {}), o);
  box(0, -1, 0, 30, 0, 40); box(-3, 16, -3, 33, 17.5, 43); for (const q of [[-1, 0, 0, 40], [30, 31, 0, 40], [0, 30, -1, 0], [0, 30, 40, 41]]) box(q[0], -1, q[2], q[1], 16, q[3]);
  box(0, 0, 6, 8, 4.5, 34); box(8, 0, 6, 8.6, 5.6, 26); for (let k = 0; k < 9; k++) box(8, 0, 26 + k, 10, 4.5 - k * 0.5, 27 + k);
  w.navLayers = L; if (L > 1) w.navRebuild = true; w.spawn = { x: 20, y: 0, z: 37, yaw: 0 }; w.exits = []; w.buildNav(); w.reachMask = w.reach(w.navIdx(20, 37, 0)); w.box = box; return w;
};
// the cells said to be reached: by column, how high. bad: one at a height never reached there before
const said = (w) => { const m = new Map(); for (let i = 0; i < w.nf.length; i++) if (w.reachMask[i] && !w.nb[i] && w.nf[i] > -Infinity) { const c = i % w.N; if (!m.has(c)) m.set(c, []); m.get(c).push(w.nf[i]); } return m; };
const wrong = (w, m0) => { let n = 0; for (const [c, L] of said(w)) for (const y of L) if (!(m0.get(c) || []).some((q) => Math.abs(q - y) < 0.9)) n++; return n; };
const same = (w, m0) => { const m = said(w); if (m.size !== m0.size) return false; for (const [c, L] of m0) { const k = m.get(c); if (!k || k.length !== L.length || L.some((y, j) => Math.abs(y - k[j]) > 0.05)) return false; } return true; };
for (const [name, L] of HALLS) {
  const THINGS = [ // (x0, x1, z0, z1, top)
    ['the shrine\'s veil up to the vault', [[4.34, 4.66, 10, 31, 16.5], [4, 29, 10.34, 10.66, 16.5], [4, 29, 30.34, 30.66, 16.5], [28.34, 28.66, 10, 31, 16.5]], {}], ['a fallen pillar', [[12, 22, 14, 16, 2]], {}], ['a fort', [[13, 17, 12, 16, 1.2]], {}], ['a gravestone', [[15, 16, 20, 20.4, 1.5]], {}], ['a stone wall', [[12, 16, 20, 20.8, 3]], { temp: true }]];
  for (const [what, B, o] of THINGS) {
    const w = hall(L), m0 = said(w), nf0 = w.nf.slice(), cols = B.map((b) => w.box(b[0], -3, b[2], b[1], b[4], b[3], o)), patch = () => { for (const c of cols) w.navPatch(c.x0 - 1, c.z0 - 1, c.x1 + 1, c.z1 + 1); };
    patch(); const up = wrong(w, m0), moved = nf0.some((y, i) => y !== w.nf[i]); for (const c of cols) c.alive = false; patch();
    check(!up && same(w, m0), `${name}, ${what}: nothing said to be reached that was not (${up} cells), and all as it was once it is gone${same(w, m0) ? '' : ' - NOT'}`);
    if (o.temp) check(!moved, `${name}, ${what}: the plan does not take it for ground`);
  }
}
{
  const w = hall(2), i = w.navIdx(15, 20, 17.6), m = w.waysFrom ? w.waysFrom([{ x: 15, y: 0, z: 20 }]) : null; w.reachMask[i] = 1;
  check(w.nf[i] > 17 && !!m && m.length === 1 && !m[0][i] && !!m[0][w.navIdx(4, 20, 4.6)], 'the ways worked out now: up the stairs to the terrace, not on to the vault, whatever the plan is said to be');
}
console.log('-- foes on the roof of it, with the net');
const roof = (lie) => {
  const S = game(hunt('exterminate')), w = hall(2); Object.assign(w, { triggers: [], exits: [], los: () => false, field: 'test' }); if (lie) for (let i = 0; i < w.nf.length; i++) if (w.nf[i] > 17) w.reachMask[i] = 1;
  S.w = S.G.world = w; S.P.pos.set(20, 0, 30); S.G.enemies.list = [foe('a', 15, 20)]; S.G.enemies.list[0].pos.y = 17.5; return S;
};
S = roof(false); acts(S, 59.5, 61.5, 'kill a clear unpaid', 'one that stood up there as the run was put aside, and stands there again as it is gone on with');
S = roof(true); acts(S, 74.5, 77.5, 'kill a clear unpaid', 'the plan says there is a way up to it, and there is none');
S = roof(true); S.G.enemies.list[0].pos.set(4, 4.5, 20); quiet(S, 300, 'one on the terrace the stairs lead up to: let be');
S = roof(true); S.G.enemies.list[0].pos.set(4, 4.5, 20); S.P.pos.set(15, 17.5, 20); quiet(S, 300, 'you up there yourself, it below: let be');
console.log(fails.length ? `\nUNSTUCK CHECK: ${fails.length} failed` : '\nUNSTUCK CHECK PASSED');
process.exit(fails.length ? 1 : 0);
