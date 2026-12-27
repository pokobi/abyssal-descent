'use strict';
// No number on a screen runs on past the point (957.0000000000001 rounds a minute, 2026-12-27): every gun and hand weapon at every rarity it
// can be of, every armour's main stat and enchantment at every rarity, every boon, skill, part and thing carried - the words and the numbers
// the screens show of them (nuicodex.js, nuitag.js, data_*.js), looked through for more than two places after the point. No browser.
//   node tests/digits_check.js            (exit code 0 = all fine; REPO=<dir>: another copy)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = process.env.REPO ? path.resolve(process.env.REPO) : path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : k === Symbol.iterator ? function* () {} : stub()), set: () => true, apply: () => stub(), construct: () => stub() });
const store = { getItem: () => null, setItem() {}, removeItem() {} };
const ctx = {
  THREE: stub(), document: stub(), console: { log() {}, warn() {}, error() {}, info() {} }, Math, JSON, Date, Promise, Map, Set, WeakMap, Symbol, Proxy, Reflect, Object, Array, Number, String, RegExp,
  setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, requestAnimationFrame() {}, performance: { now: () => 0 },
  localStorage: store, sessionStorage: store, navigator: { userAgent: '' }, location: { search: '', href: '', hostname: 'localhost' },
  addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, Image: function () {}, AudioContext: function () {}, MutationObserver: stub(),
  matchMedia: () => ({ matches: false, addEventListener() {} }),
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
// (the codex's rows of numbers are inside nuicodex.js: reached by a name given here)
const src = (f) => { const s = read('js/' + f + '.js'); return f === 'nuicodex' ? s.replace('const FACTS = {', 'const FACTS = G._facts = {') : s; };
for (const f of [...read('index.html').matchAll(/<script src="js\/([^"?]+)\.js/g)].map((m) => m[1])) { try { vm.runInContext(src(f), ctx, { filename: 'js/' + f + '.js', timeout: 8000 }); } catch (e) { /* (a script that wants a real page) */ } }
const G = ctx.G, IV = G.Inv, W = G.weapons, bad = [], n = {};
G.save = { data: { settings: {}, armStars: [], records: {}, codex: { items: {}, enemies: {}, kills: {}, buffs: {}, bosses: {} } }, write() {}, mark() {} };
const LONG = /\d\.\d{3,}|\d(?:\.\d+)?e-\d|NaN|undefined|Infinity/;
const look = (kind, id, fn) => {
  let t; try { t = fn(); } catch (e) { bad.push(`${kind} ${id}: ${e.message}`); return; }
  t = String(t === undefined || t === null ? '' : t).replace(/<[^>]*>/g, ' ').replace(/data:[^ ]*/g, ''); n[kind] = (n[kind] || 0) + 1;
  const m = LONG.exec(t); if (m) bad.push(`${kind} ${id}: ...${t.slice(Math.max(0, m.index - 24), m.index + 26).trim()}...`);
};
const RAR = Object.keys(G.RARITY), F = G._facts, up = (d) => { const i = RAR.indexOf(d.rarity); return RAR.slice(Math.max(0, i)); };
for (const [L, kind] of [[G.WEAPONS, 'weapon'], [G.MELEE, 'melee']]) for (const d of L) for (const r of up(d)) {
  const o = G.armAt(d, r); look('codex ' + kind, `${d.id} ${r}`, () => F[kind](o));
  look('words ' + kind, `${d.id} ${r}`, () => { const tr = G.traitInfo(o); return (tr ? tr.name + tr.desc : '') + (o.desc || '') + (o.traitDesc || ''); });
}
for (const k of ['attachment', 'armor', 'enemy']) if (F[k]) for (const o of { attachment: G.ATTACHMENTS, armor: G.ARMORS || Object.values(G.ARMOR_BY_ID), enemy: G.ENEMIES || [] }[k]) look('codex ' + k, o.id, () => F[k](o));
for (const [k, L] of [['part', G.ATTACHMENTS], ['boon', G.BUFFS || Object.values(G.BUFF_BY_ID)], ['skill', G.SKILLS || Object.values(G.SKILL_BY_ID)], ['item', G.ITEMS || Object.values(G.ITEM_BY_ID)]]) for (const o of L) look('words ' + k, o.id, () => (o.desc || '') + (o.traitDesc || ''));
for (const d of G.ARMORS || Object.values(G.ARMOR_BY_ID)) for (let i = 0; i < 12; i++) { let it; try { it = IV.make('armor', d.id, 1); } catch (e) { break; } look('armour', d.id, () => G.mainText(it) + ' ' + (it.ench || []).map((e) => G.enchantText(e)).join(' ')); }
for (const k in n) console.log(`${k}: ${n[k]}`);
for (const b of bad.slice(0, 40)) console.log('FAIL ' + b);
const enough = (n['codex weapon'] || 0) > 100 && (n['codex melee'] || 0) > 20 && (n['words boon'] || 0) > 100 && (n.armour || 0) > 100;
if (!enough) console.log('FAIL too little was looked at');
console.log(bad.length || !enough ? `${bad.length} FAILED` : 'DIGITS CHECK PASSED');
process.exit(bad.length || !enough ? 1 : 0);
