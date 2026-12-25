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
  const P = { pos: at(5, 50), dead: false };
  const g = Object.assign({ area: 5, stage: 'combat', state: 'playing', run: {}, areaCleared: false, engage: () => { did.push('engage'); g.bossEngaged = true; G.bosses.list = [{ id: 'g', dead: false }]; }, onBossDefeated: (b) => { did.push('fell ' + b.id); if (!o.deaf) g.areaCleared = true; }, clearArea: (q) => { did.push('clear' + (q && q.boss ? ' boss' : '')); g.areaCleared = true; }, giveReward: () => { did.push('boon'); if (!o.deaf) g.rewardPending = null; }, enterArea: (n, k) => did.push('enter ' + n + ' ' + k) }, o.g);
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

console.log('-- the guardian\'s hall');
const road = { g: { stage: 'boss', area: 14 }, w: { bossGate: { x: 20, z1: 60 }, arenaD: 60, hallShut: true } };
S = game(road); three(S, [{ pos: at(20, 63) }, { pos: at(22, 66) }]); acts(S, 9.8, 10.3, 'hall', 'everyone before the shut door for 10 s: opened');
S = game(road); three(S, [{ pos: at(20, 63) }, { pos: at(22, 80) }]); quiet(S, 200, 'one still on the road: waited for');
S = game(road); three(S, [{ pos: at(20, 63) }]); S.w.hallShut = false; quiet(S, 200, 'the door is open already: let be');
S = game(road); S.w.hallShut = false; three(S, [{ pos: at(20, 40) }, { pos: at(22, 50) }]); acts(S, 9.8, 10.3, 'engage', 'everyone past the door for 10 s and no fight: begun');
S = game(road); S.w.hallShut = false; three(S, [{ pos: at(20, 40) }, { pos: at(22, 62) }]); quiet(S, 200, 'one not in yet: let be');

console.log('-- foes nobody can get at');
const hunt = (k, more) => ({ g: { objective: Object.assign({ kind: k, wave: 2, waves: [1, 2] }, more) } });
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 3, 3), foe('b', -5, 3)]; acts(S, 59.5, 61.5, 'kill a clear unpaid,kill b clear unpaid', 'two nobody can get at for 60 s: gone, unpaid');
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 3, 3), foe('b', 8, 8)]; S.w.reachMask[8 * 20 + 8] = 1; quiet(S, 300, 'one of the two on ground there is a way to: let be, however long');
S = game(hunt('exterminate')); S.G.enemies.list = [foe('a', 3, 3)]; S.w.los = () => true; quiet(S, 300, 'one that is seen: let be');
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
S = game(hunt('defend')); S.G.enemies.list = [foe('a', 3, 3)]; quiet(S, 300, 'a defence goes by its own time: let be');

console.log('-- the guardian\'s fall');
const fight = (m) => ({ g: Object.assign({ stage: 'boss', area: 14, bossEngaged: true }, m), noExits: true });
S = game(fight()); S.G.bosses.list = [{ id: 'g1', dead: false }]; S.run(1); S.G.bosses.list[0].dead = true; acts(S, 19.5, 20.5, 'fell g1', 'down for 20 s and nothing came of it: its fall');
S = game(fight()); S.G.bosses.list = [{ id: 'g1', dead: true }]; { let t0 = 0; const end = () => { t0 += 0.05; const b = S.G.bosses.list[0]; if (t0 > 26 && b) { S.G.bosses.list = []; S.g.onBossDefeated(b); } }; S.run(60, end); check(S.did.join() === 'fell g1', 'its own end would have come at 26 s: paid once all the same (' + S.did.join() + ')'); }
S = Object.assign(game(Object.assign(fight(), { deaf: true }))); S.G.bosses.list = [{ id: 'g1', dead: true }]; S.run(120); check(S.did.join() === 'fell g1,clear boss' && S.notes.length === 2, 'its fall played out and the area not cleared by it: cleared, the fall not played again (' + S.did.join() + ')');
S = game(fight()); S.G.bosses.list = [{ id: 'g1', dead: true }, { id: 'g2', dead: false }]; quiet(S, 300, 'one of two still up: let be');
S = game(fight()); S.G.bosses.list = [{ id: 'g1', dead: false }]; quiet(S, 900, 'a long fight: let be');
S = game(fight({ bossStartT: 1 })); quiet(S, 60, 'it is on its way in: let be');
S = game(fight()); acts(S, 19.5, 20.5, 'guardian', 'no guardian came for 20 s: called again');
S = game(fight({ area: 21, areaCleared: true })); acts(S, 19.5, 20.5, 'rift', 'the last one down for 20 s and no rift: opened');
S = game(fight({ area: 21, areaCleared: true })); S.G.Rift.t = {}; quiet(S, 300, 'the rift is there and nobody goes in: let be');

console.log('-- a boon owed');
S = game({ g: { rewardPending: {} } }); acts(S, 19.5, 20.5, 'boon', 'its screen not up for 20 s: brought up');
S = game({ g: { rewardPending: {} } }); S.US.auth = () => false; acts(S, 19.5, 20.5, 'boon', 'each page its own: a guest\'s too');
S = game({ g: { rewardPending: {} } }); S.P.dead = true; quiet(S, 300, 'not of one who is down');
S = game({ g: { rewardPending: {}, state: 'buff' } }); quiet(S, 300, 'its screen up and nothing chosen yet: let be');
console.log(fails.length ? `\nUNSTUCK CHECK: ${fails.length} failed` : '\nUNSTUCK CHECK PASSED');
process.exit(fails.length ? 1 : 0);
