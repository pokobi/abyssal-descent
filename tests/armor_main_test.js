'use strict';
// Armour main stats and enchantments (data_armor.js, inventory.js, forge.js), without a browser (a few seconds):
//  (1) 10000 new pieces of each part x rarity: one main of the part's pool at the table's shares (the three every part has: half),
//      its value the rarity's; the enchantments' count, bands, no kind twice, none the main's (属性ダメ: of the main's element only)
//  (2) pieces of older saves (fixed effects of before, 属性耐性, no main, a main the part cannot have) load with a main, keep their
//      sound enchantments, and the rest drawn again; saved and read again the same
//  (3) 1000 main re-rolls a part: never the same kind again, no clash with an enchantment left; a sub re-roll never offers the main's
//      kind; the main's price x3 and the re-roll count shared
//   node tests/armor_main_test.js     (exit code 0 = all fine)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FILES = ['util', 'nums', 'data_weapons', 'data_items', 'data_armor', 'inventory', 'data_buffs', 'element', 'forge'];
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : stub()), apply: () => stub(), construct: () => stub() });
const store = { getItem: () => null, setItem() {}, removeItem() {} };
const ctx = { THREE: stub(), document: stub(), console, Math, JSON, Date, Promise, Map, Set, WeakMap, Symbol, Proxy, Reflect, Object, Array, Number, String, RegExp, Error,
  setTimeout() {}, clearTimeout() {}, setInterval() {}, clearInterval() {}, requestAnimationFrame() {}, performance: { now: () => 0 },
  localStorage: store, sessionStorage: store, navigator: { userAgent: '' }, location: { search: '', href: '', hostname: 'localhost' },
  addEventListener() {}, removeEventListener() {}, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720, Image: function () {}, AudioContext: function () {} };
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
vm.createContext(ctx);
for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f });
const G = ctx.G, IV = G.Inv;
let bad = 0; const fail = (m) => { bad++; if (bad < 20) console.log('FAIL', m); };
const clash = (it) => { const ids = it.ench.map((e) => G.ENCHANT_BY_ID[e.id].id); if (new Set(ids).size !== ids.length) return 'dup sub'; return it.ench.some((e) => G.enchClash(it.main, e)) ? 'sub = main' : ''; };

// (1) 10k pieces per part x rarity
console.log('(1) main kind shares, 10000 per part x rarity');
for (const S of G.ARMOR_SLOTS) {
  const pool = G.mainPool(S.id), W = pool.reduce((s, m) => s + m.w, 0);
  const tot = {};
  for (const r of G.RARITY_ORDER) {
    const d = G.ARMOR.find((a) => a.slot === S.id && a.rarity === r && a.mat === 'chain'), cnt = {};
    for (let i = 0; i < 10000; i++) {
      const it = IV.makeArmor(d.id);
      if (!it.main || !G.ARMOR_MAIN_BY_ID[it.main.id] || !G.ARMOR_MAIN_BY_ID[it.main.id].slots.includes(S.id)) fail('main off part ' + S.id);
      if (it.ench.length !== G.ENCH_SLOTS[r]) fail('ench count ' + r);
      const c = clash(it); if (c) fail(c + ' ' + JSON.stringify(it.main) + JSON.stringify(it.ench));
      for (const e of it.ench) { const b = G.enchantBand(G.ENCHANT_BY_ID[e.id], r); if (e.v < b[0] - 1e-9 || e.v > b[1] + 1e-9) fail('band'); if (e.id === 'elres') fail('elres'); }
      if (G.mainV(it) !== G.ARMOR_MAIN_BY_ID[it.main.id].v[G.RARITY_ORDER.indexOf(r)]) fail('value');
      cnt[it.main.id] = (cnt[it.main.id] || 0) + 1; tot[it.main.id] = (tot[it.main.id] || 0) + 1;
    }
    for (const m of pool) { const want = m.w / W, got = (cnt[m.id] || 0) / 10000; if (Math.abs(got - want) > 0.02) fail(`share ${S.id} ${r} ${m.id} ${got} vs ${want}`); }
  }
  console.log(' ', S.id, pool.map((m) => `${m.name} ${(tot[m.id] / 600).toFixed(1)}%(${(m.w / W * 100).toFixed(1)})`).join(' '));
}
// the main's element: even over 6
{ const c = {}; for (let i = 0; i < 60000; i++) { const m = G.rollMain('hands'); if (m.el) c[m.el] = (c[m.el] || 0) + 1; } console.log('  eldmg elements', JSON.stringify(c)); }
// sub kinds: every kind about as likely (no lean)
{ const c = {}; let n = 0; for (let i = 0; i < 20000; i++) for (const e of G.rollEnchants('legendary', null, null)) { c[e.id] = (c[e.id] || 0) + 1; n++; }
  const k = Object.keys(c); console.log('  sub kinds', k.length, 'min', Math.min(...Object.values(c)), 'max', Math.max(...Object.values(c))); if (k.length !== G.ENCHANTS.length) fail('sub kinds'); }
// a main eldmg: a sub eldmg of another element only
{ let same = 0, other = 0; for (let i = 0; i < 20000; i++) for (const e of G.rollEnchants('mythic', null, { id: 'eldmg', el: 'fire' })) if (e.id === 'eldmg') { if (e.el === 'fire') same++; else other++; } console.log('  main fire eldmg: sub eldmg fire', same, 'other', other); if (same || !other) fail('eldmg el'); }

// (2) old pieces
console.log('(2) old pieces');
const olds = [
  { t: 'armor', id: 'ar_head_plate_legendary', n: 1, x: 0, y: 0, r: 0, e: [{ id: 'elres', v: 8, el: 'ice' }, { id: 'crit', v: 9 }, { id: 'critd', v: 15 }, { id: 'op', v: 6 }], rr: 2 },
  { t: 'armor', id: 'ar_hands_cloth_mythic', n: 1, x: 0, y: 0, r: 0, e: [{ id: 'elres', v: 8, el: 'ice' }, { id: 'elres', v: 4, el: 'fire' }, { id: 'eldmg', v: 18, el: 'volt' }, { id: 'vamp', v: 7 }] },
  { t: 'armor', id: 'ar_chest_leather_common', n: 1, x: 0, y: 0, r: 0 },
  { t: 'armor', id: 'ar_feet_scale_epic', n: 1, x: 0, y: 0, r: 0, e: [{ id: 'move', v: 4 }, { id: 'luck', v: 6 }] },
  { t: 'armor', id: 'ar_legs_chain_rare', n: 1, x: 0, y: 0, r: 0, e: [{ id: 'red', v: 2 }, { id: 'heal', v: 6 }], m: { id: 'crit' } }, // a main its part cannot have
];
for (let rep = 0; rep < 2000; rep++) for (const o of olds) {
  const it = IV.de(JSON.parse(JSON.stringify(o))), d = G.ARMOR_BY_ID[it.id];
  if (G.armorFixed || d.fixed) fail('fixed still there');
  if (!it.main || !G.ARMOR_MAIN_BY_ID[it.main.id].slots.includes(d.slot)) fail('no main');
  if (it.ench.length !== Math.max(G.ENCH_SLOTS[d.rarity], (o.e || []).length)) fail('ench n ' + it.ench.length);
  if (it.ench.some((e) => !G.ENCHANT_BY_ID[e.id] || e.id === 'elres')) fail('elres left');
  const c = clash(it); if (c) fail('old ' + c);
  // kept: the ones that did not clash stay as they were
  for (const e of o.e || []) if (e.id !== 'elres' && !G.enchClash(it.main, e) && !it.ench.some((x) => x.id === e.id && x.v === e.v)) fail('lost ' + e.id);
  // saved and read again: the same
  const back = IV.de(JSON.parse(JSON.stringify(IV.ser(it))));
  if (JSON.stringify(back.main) !== JSON.stringify(it.main) || JSON.stringify(back.ench) !== JSON.stringify(it.ench)) fail('round trip');
  if (rep === 0) console.log(' ', o.id, (o.e || []).map((e) => e.id + (e.el ? ':' + e.el : '')).join(',') || '-', '->', G.mainText(it), '|', it.ench.map((e) => G.enchantText(e)).join(' '));
}
// the stats: main counted, nothing of the old fixed effects
{ const it = IV.de({ t: 'armor', id: 'ar_head_plate_mythic', n: 1, m: { id: 'crit' }, e: [] }); const m = IV.pieceMods(it); console.log('  mythic head crit main mods', JSON.stringify(m)); if (Math.abs(m.critChance - 0.2) > 1e-9) fail('main mod'); }

// (3) 1000 main re-rolls
console.log('(3) 1000 main re-rolls');
G.player = { equip: {}, bag: { items: [] }, recalc() {} }; G.game = Object.assign(G.game || {}, { run: { coins: 1e9 }, price: (v) => Math.round(v) });
for (const S of G.ARMOR_SLOTS) {
  const it = IV.makeArmor(G.ARMOR.find((a) => a.slot === S.id && a.rarity === 'mythic').id), seen = {};
  for (let i = 0; i < 1000; i++) {
    const was = it.main.id; G.Forge.newMain(it);
    if (it.main.id === was) fail('same main again');
    const c = clash(it); if (c) fail('reroll ' + c);
    if (it.ench.length !== 4) fail('ench lost');
    seen[it.main.id] = 1;
  }
  console.log(' ', S.id, 'kinds seen', Object.keys(seen).length, '/', G.mainPool(S.id).length);
}
// a sub re-roll never offers the main's kind
{ let hit = 0; for (let i = 0; i < 3000; i++) { const it = IV.makeArmor('ar_hands_plate_mythic'); for (const e of G.Forge.candidates(it, i % 4)) if (G.enchClash(it.main, e)) hit++; } console.log('  sub candidates of the main kind', hit); if (hit) fail('cand clash'); }
// prices: main = 3x, rr shared
{ G.Meta = null; const it = IV.makeArmor('ar_head_plate_legendary'); const c0 = G.Forge.rerollCost(it), cm = G.Forge.rerollCost(it, G.MAIN_REROLL_MUL); G.Forge.rollMain(it); const c1 = G.Forge.rerollCost(it); console.log('  price sub', c0, 'main', cm, 'sub after a main re-roll', c1, 'rr', it.rr); if (cm !== c0 * 3 || c1 !== Math.round(c0 * 1.5) || it.rr !== 1) fail('price'); }
console.log(bad ? `FAILED ${bad}` : 'ALL OK');
process.exit(bad ? 1 : 0);
