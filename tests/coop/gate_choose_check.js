'use strict';
// The gates while someone still has a choice open (js/coop/sync.js): the party does not leave until it is made. The host's page and a guest's,
// both stand-ins, the messages carried by hand between them, both players standing in the same gate. No browser (under a second).
//   - nothing open: they go
//   - a boon's cards open on the guest's page, the armourer's box's re-roll, a brew's results, a skill to give up for a new one: they wait, and go once it is closed
//   - the same on the host's own page
//   - the bag, the menu: they go (nothing is lost with those)
//   node tests/coop/gate_choose_check.js            (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'coop', 'sync.js'), 'utf8');
const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
// (anything asked of it is itself, and called it is itself: what of the game is not played here)
const blank = () => { const kept = {}; const p = new Proxy(function () {}, { get: (t, k) => (k in kept ? kept[k] : k === Symbol.iterator ? function* () {} : k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : p), set: (t, k, v) => { kept[k] = v; return true; }, apply: () => p, construct: () => p, has: () => true }); return p; };
const some = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : (t[k] = blank())) });
function page(role, id) {
  const out = [], went = [];
  const GM = some({ area: 3, state: 'playing', run: { coins: 0 }, stage: 'combat', areaCleared: true, transitioning: false, rewardPending: null, bossEngaged: false, _swapOpen: false, objective: null, waves: null });
  const K = some({ id, role, live: true, cpu: 0, hall: null, players: new Map([0, 1].map((i) => [i, { id: i, name: 'p' + i, dead: false, at: null }])), handlers: {}, talkers: () => [], send: (m) => out.push(m), relay() {}, msg() {}, go: (n, k) => went.push(k), _goT: 0, _dhT: 0, _atT: 0, _owned: null, clearViz: null });
  const forge = { up: false, isOpen: () => forge.up, choosing: () => forge.up };
  const world = { triggers: [{ _r: { x0: -1, x1: 1, z0: -1, z1: 1 }, exit: { open: true, type: 'combat' } }], interactables: [], _hall: null };
  const el = () => ({ style: {}, classList: { toggle() {}, add() {}, remove() {} }, appendChild() {}, set innerHTML(v) { this.h = v; } });
  const G = some({ Coop: K, game: GM, player: some({ dead: false, pos: { x: 0, y: 0, z: 0 } }), world, Forge: forge, Tome: { gate: () => null }, RunClock: null, Unstuck: { held: () => 0, standing: () => [] }, Strata: { doors: [] }, U: some({ V: () => blank(), esc: (s) => s }), Areas: some({ TYPES: {}, ROOMS: [] }), ui: some({ bandLines: [] }) });
  const ctx = { G, console, document: { createElement: el, body: el(), head: el(), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, performance: { now: () => 0 }, THREE: blank(), addEventListener() {}, localStorage: { getItem: () => null, setItem() {} }, location: { search: '' } }; ctx.window = ctx;
  vm.createContext(ctx); vm.runInContext(SRC, ctx); K.installSync();
  return { K, GM, G, forge, out, went };
}
function pair() {
  const H = page('host', 0), A = page('guest', 1);
  const carry = (a, b, from) => a.out.splice(0).forEach((m) => { const h = b.K.handlers[m.t]; if (h) h(Object.assign({}, m), from); });
  return { H, A, run: (s) => { for (let t = 0; t < s; t += 0.05) { A.K.onFrame(0.05); carry(A, H, 1); H.K.onFrame(0.05); carry(H, A, 0); } } };
}
const OPEN = {
  'the cards of a boon': [(p) => { p.GM.state = 'buff'; }, true],
  "the re-roll of an armourer's box": [(p) => { p.GM.state = 'modal'; p.forge.up = true; }, true],
  'the results of a brew': [(p) => { p.GM.state = 'modal'; p.GM.run.alch = {}; }, true],
  'a skill to give up': [(p) => { p.GM.state = 'modal'; p.GM._swapOpen = true; }, true],
  'the bag': [(p) => { p.GM.state = 'inv'; }, false],
  'the menu': [(p) => { p.GM.state = 'paused'; }, false],
};
const shut = (p) => { p.GM.state = 'playing'; p.forge.up = false; p.GM._swapOpen = false; p.GM.run.alch = null; };
{ const q = pair(); q.run(3); check(q.H.went.length > 0, 'nothing open: they go'); }
for (const [name, [open, waits]] of Object.entries(OPEN)) for (const who of ['A', 'H']) {
  const q = pair(), on = who === 'A' ? "the guest's page" : "the host's page";
  open(q[who]); q.run(4);
  if (!waits) { check(q.H.went.length > 0, `${name} open on ${on}: they go`); continue; }
  const kept = !q.H.went.length; shut(q[who]); q.run(3);
  check(kept && q.H.went.length > 0, `${name} open on ${on}: they wait, and go once it is closed${kept ? '' : ' (they went with it open)'}`);
}
console.log(fails.length ? `${fails.length} failed` : 'all fine'); process.exit(fails.length ? 1 : 0);
