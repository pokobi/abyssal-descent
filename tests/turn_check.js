'use strict';
// A thing in the bag turned all the way round (js/inventory.js: rot, 0-3 quarter turns), checked without a browser (a second or two):
// its cells for each turn, the ways tried for a free place, the packing, and the saves - an older one's true / false among them.
//   node tests/turn_check.js      (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : stub()), apply: () => stub(), construct: () => stub() });
const store = { getItem: () => null, setItem() {}, removeItem() {} };
const ctx = {
  THREE: stub(), document: stub(), console: { log() {}, warn() {}, error() {}, info() {} }, Math, JSON, Date, Promise, Map, Set, WeakMap, Symbol, Proxy, Reflect, Object, Array, Number, String, RegExp,
  setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, requestAnimationFrame() {}, performance: { now: () => 0 },
  localStorage: store, sessionStorage: store, navigator: { userAgent: '' }, location: { search: '', href: '', hostname: 'localhost' },
  addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, Image: function () {}, AudioContext: function () {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
const FILES = [...read('index.html').matchAll(/<script src="js\/([^"?]+)\.js/g)].map((m) => m[1]);
for (const f of FILES) { try { vm.runInContext(read('js/' + f + '.js'), ctx, { filename: 'js/' + f + '.js', timeout: 8000 }); } catch (e) { /* (a script that wants a real page) */ } }
const G = ctx.G, IV = G.Inv, fails = [];
const check = (ok, what) => { if (!ok) fails.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const set = (l) => l.map((c) => c.join(':')).sort().join(' ');

const things = G.VALUABLES.map((v) => ['valuable', v.id]).concat(G.ARMOR.slice(0, 12).map((a) => ['armor', a.id]), G.WEAPONS.slice(0, 12).map((w) => ['gun', w.id]), G.MELEE.slice(0, 8).map((m) => ['melee', m.id]));
const mk = ([t, id]) => ({ uid: Math.random(), type: t, id, n: 1, x: 0, y: 0, rot: 0, ench: [] });

// ---- the cells of each turn: a quarter clockwise of the turn before, inside the box the thing says it has
{
  let bad = '';
  for (const T of things) for (let r = 0; r < 4; r++) {
    const it = Object.assign(mk(T), { rot: r }), [w, h] = IV.size(it), a = IV.cellsOf(it, r), b = IV.cellsOf(it, (r + 1) & 3);
    if (set(a.map(([x, y]) => [h - 1 - y, x])) !== set(b) || a.some(([x, y]) => x < 0 || y < 0 || x >= w || y >= h) || Math.max(...a.map((c) => c[0])) !== w - 1 || Math.max(...a.map((c) => c[1])) !== h - 1) bad += ` ${T[1]}@${r}`;
  }
  check(!bad, `each turn is a quarter clockwise of the one before, four come round (${things.length} things)${bad}`);
}
{ const k = mk(['valuable', 'r_keys']); check([0, 1, 2, 3].map((r) => set(IV.cellsOf(k, r))).join(' | ') === '0:0 0:1 1:0 | 0:0 1:0 1:1 | 0:1 1:0 1:1 | 0:0 0:1 1:1', 'the L of the key ring points each of the four ways'); }
check(set(IV.cellsOf(mk(['valuable', 'r_keys']), true)) === '0:0 1:0 1:1' && set(IV.cellsOf(mk(['valuable', 'r_keys']), false)) === '0:0 0:1 1:0', 'a turn given as true / false is what it always was');

// ---- the ways tried
{
  const n = (T, r) => IV.turns(mk(T), r || 0).join();
  check(n(['valuable', 'r_keys']) === '0,1,2,3' && n(['valuable', 'r_sigil']) === '0' && n(['valuable', 'r_spine']) === '0,1', 'the ways that take other cells: four of an L, one of a cross, two of a step');
  const gun = G.WEAPONS.find((w) => IV.gunSize(w)[0] === 4), bl = G.MELEE.find((m) => IV.baseSize(mk(['melee', m.id]))[1] === 3);
  check(n(['gun', gun.id]) === '0,1' && n(['gun', gun.id], 1) === '1,0' && n(['gun', gun.id], 2) === '2,1' && n(['melee', bl.id]) === '0,3', 'a gun lies or stands, a blade laid down points to the right');
}

// ---- a place only an upside-down L has
{
  const c = IV.container(2, 2, 't', 'box'); c.mask = ['.X', 'XX'];
  const it = mk(['valuable', 'r_keys']), s = IV.findSpot(c, it);
  check(!!s && s.rot === 2 && IV.fitsAt(c, it, 0, 0, 2) && !IV.fitsAt(c, it, 0, 0, 0) && !IV.fitsAt(c, it, 0, 0, 1) && !IV.fitsAt(c, it, 0, 0, 3), 'an L finds the place that takes it upside down only');
}

// ---- packed at random, many times: nothing lies on anything, nothing is lost, and what was packed before still is
{
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let clash = 0, lost = 0, sorted = 0, moved = 0, turned = 0; const was = IV.changed; IV.changed = () => {};
  for (let k = 0; k < 400; k++) {
    const c = IV.container(4 + Math.floor(rnd() * 6), 4 + Math.floor(rnd() * 3), 't', 'box');
    for (let i = 0; i < 14; i++) { const it = mk(things[Math.floor(rnd() * things.length)]); it.rot = Math.floor(rnd() * 4); const s = IV.findSpot(c, it); if (s) { Object.assign(it, s); c.items.push(it); } }
    const over = () => { const at = new Set(); let n = 0; for (const it of c.items) for (const [x, y] of IV.cellsOf(it)) { const q = (it.x + x) + ',' + (it.y + y); if (at.has(q) || !IV.open(c, it.x + x, it.y + y)) n++; at.add(q); } return n; };
    clash += over(); const ids = c.items.map((o) => o.id).sort().join(), at = c.items.map((o) => [o.x, o.y, o.rot].join()).join(' ');
    if (IV.sortContainer(c)) sorted++; else if (c.items.map((o) => [o.x, o.y, o.rot].join()).join(' ') !== at) moved++;
    clash += over(); if (c.items.map((o) => o.id).sort().join() !== ids) lost++; turned += c.items.filter((o) => o.rot > 1).length;
  }
  IV.changed = was;
  check(!clash && !lost && !moved, `400 bags filled and sorted: nothing overlaps, nothing lost, one that cannot be sorted stays as it was (${sorted} sorted, ${turned} things turned past a quarter)`);
  check(sorted >= 380, 'nearly every one of them can be sorted');
}

// ---- the saves
{
  const back = (r) => IV.de({ t: 'valuable', id: 'r_keys', n: 1, x: 1, y: 2, r }).rot;
  check([0, 1, 2, 3].every((r) => { const s = IV.ser(Object.assign(mk(['valuable', 'r_keys']), { rot: r })); return s.r === r && back(s.r) === r; }), 'saved and read back as it was turned');
  check(back(true) === 1 && back(false) === 0 && back(undefined) === 0 && IV.ser(Object.assign(mk(['valuable', 'r_keys']), { rot: true })).r === 1, 'an older save reads as it was');
}
console.log(fails.length ? `\nTURN CHECK FAILED (${fails.length})` : '\nTURN CHECK PASSED');
process.exit(fails.length ? 1 : 0);
