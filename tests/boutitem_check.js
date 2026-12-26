'use strict';
// Nothing carried is used in a match between players (abilities.js A.itemOff), checked without a browser (some seconds): the page's own
// scripts in a bare node vm.
//   1 out of a match all of it goes as ever: the flask, the kit, what is drunk, a queue of it, a throwable taken in the hand
//   2 in one: none of it does, by its key or out of the bag, nothing is taken, and it is said; what mends or raises a thing neither
//   3 the 擲弾兵's endless grenades are thrown still; another kind chosen meanwhile is not taken in the hand
//   4 a grenade launcher fires what is carried
//   5 the bot throws nothing; one with no launcher is given nothing to throw
//   node tests/boutitem_check.js            (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : k === Symbol.iterator ? function* () {} : stub()), set: () => true, apply: () => stub(), construct: () => stub() });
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
for (const f of [...read('index.html').matchAll(/<script src="js\/([^"?]+)\.js/g)].map((m) => m[1])) { try { vm.runInContext(read('js/' + f + '.js'), ctx, { filename: 'js/' + f + '.js', timeout: 8000 }); } catch (e) { /* (a script that wants a real page) */ } }
const G = ctx.G, IV = G.Inv, A = G.abilities, GM = G.game, fails = [], said = [];
const check = (ok, what) => { if (!ok) fails.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const keys = new Set(), down = new Set();
Object.assign(G.input, { hit: (k) => keys.delete(k), down: (k) => down.has(k), keyName: (k) => k, mouse: [], mpressed: [], mreleased: [], mx: 0, my: 0 }); // (the files hold on to it)
G.save = { data: { settings: {}, armStars: [], records: {}, codex: {} }, write() {}, mark() {} };
G.sfx = stub(); G.fx = stub(); G.scene = stub(); G.Meta = null; G.world = stub(); G.combat = stub(); G.avatar = { tpK: 0 }; G.K = (k) => k;
let wheel = 0;
G.ui = new Proxy({ toastSmall: (s) => said.push(s), toast: (s) => said.push(s), itemWheel: () => { wheel++; }, itemWheelClose: () => null }, { get: (t, k) => (k in t ? t[k] : stub()) });
const Pl = G.Player || G.player.constructor, P = Object.create(Pl.prototype);
let cls = 'soldier';
Object.assign(P, { cls, buffs: new Map(), temps: new Map(), permMaxHp: 0, hp: 40, dead: false, skills: [null], perks: [], weapons: [], wIdx: 0, meleeMode: false, spec: {}, isel: {}, st: {}, equip: { head: null, chest: null, legs: null, hands: null, feet: null },
  stats: { maxHp: 100 }, handsBlocked: () => false, beginHands() {}, grenadeSel: 'g_frag', kits: 2, flask: 3 });
P.bag = IV.container(8, 8, 'x', 'bag'); P.spec = { g: IV.container(3, 1, 'x', 'spec'), c1: IV.container(3, 1, 'x', 'spec'), h: IV.container(1, 1, 'x', 'spec') };
G.player = P;
const bag = () => JSON.stringify(IV.pcs(P).reduce((a, c) => a.concat(c.items), []).map((o) => [o.id, o.n]).sort()) + ' ' + P.flask + ' ' + P.kits;
// (what an item's motion would do at its end, at once)
let anim = null; G.ItemAnim = { busy: () => false, left: () => null, kindOf: () => 'drink', play: (k, id, fn) => { anim = id; fn(); return true; }, aim: null };
A.applyItem = () => {};
let endless = false; G.Classes.infFrag = () => endless;
let held = null; const GH = G.GrenHold;
GM.run = { coins: 0, buffs: {} }; GM.state = 'playing'; GM.bout = false;
try { A.init && A.init(); } catch (e) { /* (its rope wants a real scene) */ }
const drink = 'u_plate', stun = G.ITEMS.find((i) => i.cat === 'grenade' && i.id !== 'g_frag').id;
const fill = () => { P.bag.items.length = 0; for (const k in P.spec) P.spec[k].items.length = 0; { const it = IV.make('item', drink, 3); it.x = it.y = 0; P.spec.c1.items.push(it); } IV.put(P.bag, IV.make('item', stun, 2)); IV.put(P.bag, IV.make('item', 'g_frag', 2)); P.flask = 3; P.kits = 2; P.hp = 40; P.grenadeSel = 'g_frag'; said.length = 0; anim = null; };
const tap = (k) => { keys.add(k); down.add(k); A.updateItemKeys(0.016); down.delete(k); A.updateItemKeys(0.016); keys.clear(); };
const ways = { 'the flask': () => G.Flask.use(), 'the kit': () => G.Medkit.use(), 'the flask\'s key': () => tap('flask'), 'an item': () => A.useItemId(drink), 'a queue of it': () => { A.queueUse(drink, 2); A.tickUseQueue(); }, 'its key': () => { P.isel.c1 = drink; tap('item1'); } };
const inHand = () => { const on = !!GH.active(); if (on) GH.putAway(true); return on; };

// ---- 1, 2 ----
for (const bout of [false, true]) {
  GM.bout = bout;
  for (const [name, fn] of Object.entries(ways)) {
    fill(); const b0 = bag(); let err = ''; try { fn(); } catch (e) { err = e.message; }
    if (!bout) check(!err && !!anim && !said.includes('対戦中は使えない'), `out of a match ${name} goes (${anim}) ${err}`);
    else check(!err && !anim && bag() === b0 && said.join() === '対戦中は使えない', `in a match ${name} does not: ${said.join()} ${err}`);
    A.useQueue = null; A.press = null;
  }
  fill(); let err = ''; try { tap('grenade'); } catch (e) { err = e.message; }
  const on = inHand(); check(!err && on === !bout && (!bout || said.join() === '対戦中は使えない'), `a throwable in the hand: ${on} ${err}`); A.press = null;
}
GM.bout = true;
{ fill(); G.weapons.durOf = () => 0.5; const n = G.Dur.useKit({ w: {}, def: { name: 'x' } }, IV.make('item', 'u_repair', 1), P.bag); check(n === -1 && said.join() === '対戦中は使えない', 'a repair kit mends nothing'); }
{ const s = read('js/invui.js'); check(['chiselOn(f, it, a)', 'boxOn(f, it, piece)', 'mend(f, it, piece)'].every((f) => s.replace(/\r/g, '').includes(`function ${f} {\n    if (noUse()) return;`)) && (s.match(/if \(noUse\(\)\) return; UIV\.close\(\);/g) || []).length === 3, 'nor does the bag: what raises, mends or is drunk'); }

// ---- 3 the endless ones ----
endless = true;
fill(); P.grenadeSel = stun; check(A.grenThrow() === 'g_frag' && A.grenAny(), 'the endless grenade is the one taken, whatever is chosen');
tap('grenade'); check(!!GH.active() && P.grenadeSel === 'g_frag' && !said.length, 'and it comes into the hand'); P.grenadeSel = stun; try { GH.refresh(); } catch (e) { fails.push('refresh ' + e.message); }
check(A.itemOff(stun) && !A.itemOff('g_frag'), 'another kind is not'); GH.putAway(true); A.press = null;
endless = false;

// ---- 4 a launcher ----
fill(); check(!A.grenAny(), 'no launcher, not that class: the kinds are not gone through'); P.weapons = [{ def: { arch: 'gl' } }];
check(A.grenAny() && A.grenPick() === 'g_frag' && A.grenThrow() === null, 'a launcher has its round, the hand none'); A.cycleGrenade(); check(P.grenadeSel === stun && A.grenPick() === stun, 'and another kind can be loaded');
fill(); tap('grenade'); check(!inHand() && said.join() === '対戦中は使えない', 'a tap of the key throws none with one either'); P.weapons = [];

// ---- 5 ----
{ const b = read('js/coop/vsbot.js'), v = read('js/coop/versus.js'); check(!/lob\(|g_frag|g_flash|cd\.(frag|flash)/.test(b), 'the bot throws nothing'); check(/if \(!have\.length && P\.weapons\.some\(\(w\) => w && w\.def\.arch === 'gl'\)\)/.test(v), 'only a launcher is given rounds'); }
console.log(fails.length ? `${fails.length} FAILED` : 'BOUTITEM CHECK PASSED');
process.exit(fails.length ? 1 : 0);
