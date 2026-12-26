'use strict';
// What is yours is in the codex (inventory.js IV.noteAll), and so on the hall's rack (js/armory.js), whichever way it came - checked
// without a browser (some seconds): the page's own scripts in a bare node vm. A part that went straight onto a weapon, or a thing put in
// the bag by hand, was not written down (before 2026-12-27).
//   1 every attachment there is, picked up with its socket free: it goes on by itself, and is written down; so too out of a chest at once
//   2 bought at a stall and put straight on; put in the bag by hand; on a gun or a blade picked up; a starting kit's part as the part it is
//   3 what is not yours is not: on a stall, in an open chest
//   4 what was missed before is taken in at the next area's entry and at the run's end
//   node tests/codexget_check.js            (exit code 0 = all fine; REPO=<dir>: another copy)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.REPO ? path.resolve(process.env.REPO) : path.resolve(__dirname, '..');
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
// (game.js keeps the player it made at the start in a variable of its own: here it is the one made below)
const src = (f) => { const s = read('js/' + f + '.js'); return f === 'game' ? s.replace('GM.price = function (base, noVisits) {', 'GM._do = doInteract; $& P = G.player;') : s; };
for (const f of [...read('index.html').matchAll(/<script src="js\/([^"?]+)\.js/g)].map((m) => m[1])) { try { vm.runInContext(src(f), ctx, { filename: 'js/' + f + '.js', timeout: 8000 }); } catch (e) { /* (a script that wants a real page) */ } }
const G = ctx.G, IV = G.Inv, W = G.weapons, GM = G.game, fails = [];
const check = (ok, what) => { if (!ok) fails.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const real = G.save.mark; G.save = { data: { settings: {}, armStars: [], records: {}, codex: { items: {}, enemies: {}, kills: {}, buffs: {}, bosses: {} } }, write() {}, mark: real };
G.sfx = stub(); G.fx = stub(); G.scene = stub(); G.Meta = null; G.world = stub(); G.combat = stub();
G.ui = new Proxy({ toastSmall() {}, toast() {}, choice: (t, d, o) => o[0].onPick() }, { get: (t, k) => (k in t ? t[k] : stub()) });
const Pl = G.Player || G.player.constructor, P = Object.create(Pl.prototype), items = () => G.save.data.codex.items, has = (id) => !!items()[id];
Object.assign(P, { cls: 'soldier', buffs: new Map(), temps: new Map(), hp: 100, skills: [null], perks: [], weapons: [], wIdx: 0, meleeMode: false, isel: {}, st: {}, stats: { maxHp: 100, weaponSlots: 2 }, pos: { clone: () => ({ add: () => ({}) }) }, recalc() {} });
G.player = P; W.equip = () => {}; W.melee = stub(); W.switchTo = () => {}; W.gunsInOrder = () => P.weapons.slice();
GM.run = { coins: 1e6 }; GM.state = 'playing';
const wipe = () => { for (const k in items()) delete items()[k]; };
const fresh = (gun, blade) => { P.weapons = gun ? [W.make(gun)] : []; P.melee = W.makeMelee(blade || 'fists'); P.equip = { head: null, chest: null, legs: null, hands: null, feet: null }; P.spec = { g: IV.container(3, 1, 'x', 'spec'), c1: IV.container(3, 1, 'x', 'spec'), h: IV.container(1, 1, 'x', 'spec') }; P.spec.g.accept = P.spec.c1.accept = P.spec.h.accept = () => false; P.bag = IV.container(10, 8, 'x', 'bag'); wipe(); };
const list = G.ATTACHMENTS.filter((a) => !a.given), blade = G.MELEE.find((m) => !m.legacy && m.id !== 'fists' && G.attOk(G.ATTACHMENTS.find((a) => a.slot === 'core'), { def: m })), gunFor = (a) => (G.WEAPONS.find((d) => G.attOk(a, { def: d, atts: {} })) || {}).id;
const on = (a) => P.weapons.concat(P.melee).some((w) => w && w.atts && w.atts[a.slot] === a.id);

// ---- 1 ----
for (const [name, take] of [['picked up', (it) => IV.stow(P, it)], ['out of a chest at once', (it) => G.Haul.take(it, G.Haul.batch(), true)]]) {
  let n = 0; const miss = [], off = [];
  for (const a of list) { const g = gunFor(a); if (!g) continue; fresh(g); try { take(IV.make('att', a.id, 1)); } catch (e) { miss.push(a.id + ':' + e.message); continue; } n++; if (!on(a)) off.push(a.id); if (!has(a.id)) miss.push(a.id); }
  check(n > 40 && !off.length && !miss.length, `an attachment ${name}, its socket free: ${n} kinds, ${off.length} not fitted, ${miss.length} not in the codex ${miss.slice(0, 6)}`);
}
// ---- 2 ----
{ const miss = []; let n = 0, err = '';
  for (const a of list) { const g = gunFor(a); if (!g) continue; fresh(g); GM.price(1); const o = { kind: 'attachment', obj: a, price: 10, pos: { clone: () => ({ setY: () => ({}) }) }, slot: { y: 0 }, mesh: { visible: true, children: [] } }; try { GM._do({ type: 'offer', o }); } catch (e) { err = e.message; } n++; if (!on(a) || !has(a.id)) miss.push(a.id); }
  check(!miss.length, `bought and put straight on: ${n} kinds, ${miss.length} not in the codex ${miss.slice(0, 6)} ${err}`); }
{ const ids = [['att', 'o_reddot'], ['armor', G.ARMORS ? G.ARMORS[0].id : Object.keys(G.ARMOR_BY_ID)[0]], ['item', 'u_plate']], miss = [];
  for (const [t, id] of ids) { fresh('starter'); const it = t === 'armor' ? IV.make('armor', id, 1) : IV.make(t, id, 1), chest = IV.container(6, 6, 'x', 'chest'); IV.put(chest, it); if (has(id)) miss.push('chest ' + id); IV.remove(chest, it); it.x = it.y = 0; P.bag.items.push(it); IV.changed(P.bag); if (!has(id)) miss.push(id); }
  check(!miss.length, `put in the bag by hand (invui.js): ${miss}`); }
{ const a = list.find((x) => x.slot === 'optic' && gunFor(x)), g = gunFor(a), c = list.find((x) => x.slot === 'core');
  fresh('starter'); const w = W.make(g); w.atts[a.slot] = a.id; const it = GM.gunItem(w); IV.put(P.bag, it); check(has(a.id), 'the part on a gun put away in the bag');
  fresh('starter'); const m = W.makeMelee(blade.id); m.atts = { core: c.id }; IV.put(P.bag, GM.meleeItem(m)); check(has(c.id), 'the core in a blade put away in the bag');
  const kit = G.ATTACHMENTS.concat(Object.values(G.ATT_BY_ID)).find((x) => x.of); if (kit) { fresh('starter'); IV.noteAll && IV.noteAll(P); P.bag.items.push(Object.assign(IV.make('att', kit.id, 1), { x: 0, y: 0 })); IV.changed(P.bag); check(has(kit.of) && !has(kit.id), `a starting kit's part is written down as the part it is (${kit.of})`); } }
// ---- 3 ----
{ fresh('starter'); const c = IV.container(8, 8, 'x', 'chest'); for (const a of list.slice(0, 8)) IV.put(c, IV.make('att', a.id, 1)); IV.changed(c); IV.changed(P.bag); check(!list.slice(0, 8).some((a) => has(a.id)), 'what lies in an open chest is not'); }
// ---- 4 ----
{ const a = list.find((x) => gunFor(x)); fresh(gunFor(a)); P.weapons[0].atts[a.slot] = a.id; wipe(); const n = IV.noteAll ? IV.noteAll(P) : 0; check(n >= 2 && has(a.id) && has(P.weapons[0].id) && IV.noteAll(P) === 0 && items()[a.id] === 1, `what was missed is taken in, once (${n})`);
  const s = read('js/game.js').replace(/\r/g, ''); check(/GM\.enterArea = function \(n, kind\) \{[\s\S]{0,700}IV\.noteAll\(P\)|GM\.enterArea = function \(n, kind\) \{[\s\S]{0,700}G\.Inv\.noteAll\(P\)/.test(s) && /function recordRun\(\) \{[\s\S]{0,300}G\.Inv\.noteAll\(P\)/.test(s), 'at an area\'s entry and at a run\'s end'); }
console.log(fails.length ? `${fails.length} FAILED` : 'CODEXGET CHECK PASSED');
process.exit(fails.length ? 1 : 0);
