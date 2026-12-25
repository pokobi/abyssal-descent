'use strict';
// Getting a fallen teammate up when three play (js/coop/team.js): three pages, all stand-ins, the messages carried by hand between them (the
// host sends a guest's on to the other). No browser (under a second).
//   - two teammates at the same fallen one: its bar follows the one further on and never goes back, and the one further behind letting go
//     does not break it off; the one further on letting go does, and the bar is the other's then
//   - the one further on done first: the other's bar goes, nothing is called broken off
//   - two fallen side by side: the nearer is the one, and the one being got up stays the one, whichever comes first in the list
// In a real shared game: tests/coop/revive_trio_test.js
//   node tests/coop/revive_trio_check.js            (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'coop', 'team.js'), 'utf8');
const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
// whatever else the file asks for: something that can be called, read and gone through, and is nothing
const nothing = () => { const p = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : k === 'then' ? undefined : k in t && k !== 'name' && k !== 'length' ? t[k] : p), set: (t, k, v) => { t[k] = v; return true; }, apply: () => p, construct: () => p }); return p; };
const or = (o) => { const n = nothing(); return new Proxy(o, { get: (t, k) => (k in t || typeof k === 'symbol' ? t[k] : n) }); };
let NOW = 0;
class V3 { constructor(x, y, z) { this.x = x || 0; this.y = y || 0; this.z = z || 0; } clone() { return new V3(this.x, this.y, this.z); } copy(o) { this.x = o.x; this.y = o.y; this.z = o.z; return this; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } setY(y) { this.y = y; return this; } project() { return this; } distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); } }
function page(id, at) {
  const els = [], out = [], keys = {}, node = () => { const q = {}; const e = or({ style: or({ setProperty() {} }), className: '', querySelector: (s) => q[s] || (q[s] = node()), querySelectorAll: () => [], children: [0, 1, 2].map(() => or({ style: {} })), remove() {}, appendChild() {} }); els.push(e); return e; };
  const doc = or({ createElement: node, documentElement: or({ classList: { contains: () => false, toggle() {}, add() {}, remove() {} } }), querySelector: () => null, body: or({ appendChild() {} }), head: or({ appendChild() {} }) });
  const P = or({ pos: at, dead: false, revives: 0, stats: { maxHp: 100 }, handsBlocked: () => false, beginHands() {}, handsHooks: {}, update() {}, forward: () => new V3(0, 0, -1) });
  const GM = or({ state: 'playing', run: {}, won: false, transitioning: false, _warming: false, objective: null });
  const said = [];
  const K = or({ id, name: 'p' + id, role: id ? 'guest' : 'host', live: true, net: or({}), hall: null, cols: {}, players: new Map(), handlers: {}, chatting: false, _teamHook: undefined, _teamOn: 0, _vxDepth: 0, onFrame: undefined, onGaveRevive: undefined, layOf: undefined, cleanName: undefined, samePlace: undefined, boutOn: () => false,
    screenUp: () => false, notice() {}, send: (m) => out.push(JSON.parse(JSON.stringify(m))), relay: (m, from) => out.push(Object.assign(JSON.parse(JSON.stringify(m)), { _not: from })), msg: (t) => said.push(t), rise() { P.dead = false; } });
  const U = or({ V: (x, y, z) => new V3(x, y, z), clamp: (v, a, b) => Math.max(a, Math.min(b, v)), esc: (s) => s });
  const G = or({ Coop: K, U, game: GM, player: P, input: or({ down: (k) => !!keys[k], pressed: {} }), BIND: { ping: [] }, K: () => 'E', world: or({}), camera: or({ position: new V3() }), Post: null, ItemAnim: null, HudLay: null, renderer: null, save: { data: { settings: {} } }, RunLog: { took: () => null } });
  const ctx = { G, document: doc, console, performance: { now: () => NOW }, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, addEventListener() {}, innerWidth: 1000, innerHeight: 800, THREE: nothing(), Math, JSON };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(SRC, ctx); K.installTeam();
  const rv = els.find((e) => e.id === 'coop-rv');
  return { id, K, P, keys, out, said, bar: () => ({ on: rv.style.display === 'block', txt: rv._t, k: +rv._k, cls: String(rv._c || '') }) };
}
// three at the places given; those of `down` lie there. order: the order each page knows the others in
function room(places, down) {
  const L = places.map((p, i) => page(i, new V3(p[0], 0, p[1])));
  for (const a of L) for (const b of L) if (a !== b) a.K.players.set(b.id, { id: b.id, name: 'p' + b.id, pos: b.P.pos.clone(), to: b.P.pos.clone(), dead: down.includes(b.id) });
  for (const i of down) L[i].P.dead = true;
  const give = (to, m, from) => { const h = L[to].K.handlers[m.t]; if (h) h(m, from); };
  const carry = () => {
    for (const g of L.slice(1)) for (const m of g.out.splice(0)) give(0, m, g.id);
    for (const m of L[0].out.splice(0)) for (const g of L.slice(1)) if (m._not !== g.id) give(g.id, m, 0);
    for (const a of L) for (const rp of a.K.players.values()) rp.dead = L[rp.id].P.dead;
  };
  // (each: looked at after every frame)
  const run = (sec, each) => { for (let t = 0; t < sec - 1e-9; t += 0.05) { NOW += 50; for (const p of L) p.K.onFrame(0.05); carry(); if (each) each(); } };
  return { L, run };
}
for (const [name, first, second, low] of [['a guest down, the host first', 0, 1, 2], ['a guest down, the other guest first', 1, 0, 2], ['the host down, a guest first', 2, 1, 0]]) {
  const places = [[0, 0], [0, 0], [0, 0]]; places[first] = [1, 0]; places[second] = [-1, 0];
  { // the one behind lets go; then the one further on is done
    const { L, run } = room(places, [low]), D = L[low]; let last = 0, back = 0, red = 0;
    const see = () => { const b = D.bar(); if (D.P.dead && b.k < last - 0.02) back++; last = b.k; if (b.cls.includes('fail')) red++; };
    L[first].keys.interact = true; run(2); last = D.bar().k; L[second].keys.interact = true; run(1.5, see);
    check(!back && D.bar().txt === `p${first} が蘇生中` && last > 0.6, `${name}: two at it, the bar is the one's further on and never goes back (${(last * 100).toFixed(0)}%, back ${back})`);
    L[second].keys.interact = false; run(0.5, see);
    check(!red && !back && D.bar().txt === `p${first} が蘇生中`, `${name}: the one behind letting go breaks nothing off (red ${red})`);
    L[second].keys.interact = true; let bad = 0; run(1.6, () => { if (L[second].bar().cls.includes('fail')) bad++; });
    check(!D.P.dead && !bad, `${name}: up by the first, the other's bar goes with no word of breaking off (red ${bad})`);
  }
  { // the one further on lets go: told, then the other's goes on
    const { L, run } = room(places, [low]), D = L[low]; let red = 0;
    L[first].keys.interact = true; run(2); L[second].keys.interact = true; run(1); L[first].keys.interact = false; run(0.1, () => { if (D.bar().cls.includes('fail')) red++; }); run(1);
    check(red > 0 && D.P.dead && D.bar().txt === `p${second} が蘇生中`, `${name}: the one further on letting go is told, then the bar is the other's (${D.bar().txt})`);
  }
}
{ // two down side by side: 1 further up the list than 2; the one at 2 comes within reach of 1 on the way
  const { L, run } = room([[0, 0], [5, 0], [1, 0]], [1, 2]), H = L[0];
  H.keys.interact = true; run(2); const k0 = H.bar().k; for (const rp of H.K.players.values()) if (rp.id === 1) rp.pos.x = rp.to.x = -1; run(1);
  check(H.bar().txt === 'p2 を蘇生中' && H.bar().k > k0, `two down side by side: the one being got up stays the one (${H.bar().txt}, ${(H.bar().k * 100).toFixed(0)}%)`);
  run(2.5); check(!L[2].P.dead && L[1].P.dead, 'and is up in the time of one');
}
{ // both within reach from the start: the nearer (the others draw the one kneeling at the nearer, body.js)
  const { L, run } = room([[0, 0], [2.4, 0], [1, 0]], [1, 2]), H = L[0];
  run(0.1); const say = H.bar().txt; H.keys.interact = true; run(1);
  check(/p2 を蘇生$/.test(say) && H.bar().txt === 'p2 を蘇生中', `two within reach: the nearer is the one got up (${say} / ${H.bar().txt})`);
}
console.log(fails.length ? `${fails.length} failed` : 'all fine'); process.exit(fails.length ? 1 : 0);
