'use strict';
// Which armour goes on by itself (js/autowear.js), checked without a browser (a second or two): the page's own scripts in a bare node vm,
// a player of a given class with given boons, and pieces laid before IV.better / IV.autoWear / IV.spareFor.
//   node tests/autowear_check.js            (exit code 0 = all fine)
//   node tests/autowear_check.js -v         (and what every build makes of the same pieces)
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), VERB = process.argv.includes('-v');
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

// (what one piece is worth, by itself: without the sets of one material, which have a check of their own - armorset_check.js)
G.ArmorSet = null;
// ---- a player ----
G.save = { data: { settings: {} }, write() {}, mark() {} };
G.game = { run: { log: {} }, time: 0, area: 3 }; G.Meta = null; G.sfx = stub(); G.ui = { toastSmall() {}, toast() {}, feed() {} };
const Pl = G.Player || (G.player && G.player.constructor);
const player = (cls, boons, worn, log) => {
  const c = G.Classes.of(cls), P = Object.create(Pl.prototype);
  Object.assign(P, { cls, buffs: new Map(boons || []), temps: new Map(), permMaxHp: 0, hp: 100, skills: [null], perks: [], wIdx: 0, meleeMode: false, pos: { clone: () => ({ add: () => ({}) }) }, spec: {}, equip: { head: null, chest: null, legs: null, hands: null, feet: null }, armLock: {}, bag: { cols: 20, rows: 20, items: [], kind: 'bag' } });
  G.player = P; Object.assign(P.equip, worn || {}); P.recalc();
  const w = G.weapons.make(c.gun); P.weapons = [w]; P.melee = { id: c.melee, def: G.MELEE_BY_ID[c.melee], atts: {}, ver: 0 };
  P.skills = [{ id: c.ult, lv: 1 }, { id: c.skill, lv: 1 }];
  G.game.run = { log: log || {} }; G.save.data.armStars = { [cls]: [] };   // (no stars, unless a check gives some)
  P.recalc(); return P;
};
const mk = (slot, mat, rar, main, ench, dur) => { const it = { type: 'armor', id: `ar_${slot}_${mat}_${rar}`, n: 1, uid: Math.random(), main: typeof main === 'string' ? { id: main } : main, ench: (ench || []).map(([id, v]) => ({ id, v })) }; if (!G.ARMOR_BY_ID[it.id]) throw new Error('no ' + it.id); if (dur !== undefined) it.dur = dur * G.armorMaxDur(G.ARMOR_BY_ID[it.id]); return it; };
const full = (mat, rar, but) => { const o = {}; for (const s of ['head', 'chest', 'legs', 'hands', 'feet']) o[s] = mk(s, mat, rar, 'hp', []); return Object.assign(o, but || {}); };

try {
  check(!!Pl && typeof Pl.prototype.statsWith === 'function', 'the player answers for another set of armour (statsWith)');
  let P = player('soldier', [], full('leather', 'rare'));
  const before = JSON.stringify(P.stats), a0 = P.statsWith(P.equip); check(JSON.stringify(a0) === before, 'statsWith of what is worn is what recalc gave');
  P.statsWith({ head: null, chest: null, legs: null, hands: null, feet: null }, true); check(JSON.stringify(P.stats) === before && P.equip.head, '... and asking changes nothing');

  // ---- the ways of playing ----
  const BUILDS = {
    crit: () => player('sniper', [['s_critChance_3', 3], ['s_critMul_3', 2], ['s_dmg_2', 2]], full('leather', 'rare'), { ['w:' + G.Classes.of('sniper').gun]: 60000 }),
    skill: () => player('mage', [['s_skillDmg_3', 3], ['s_cdr_3', 2]], full('leather', 'rare'), { 's:fireball': 50000, ['w:' + G.Classes.of('mage').gun]: 9000 }),
    melee: () => player('blade', [['s_meleeDmg_3', 3], ['s_dmg_2', 1]], full('leather', 'rare'), { ['w:' + G.Classes.of('blade').melee]: 60000, ['w:' + G.Classes.of('blade').gun]: 4000 }),
    blast: () => player('grenadier', [['s_explosionDmg_3', 3]], full('leather', 'rare'), { ['w:' + G.Classes.of('grenadier').gun]: 40000, 'g:g_frag': 20000 }),
    react: () => player('mage', [['s_elMastery_3', 3]], full('leather', 'rare'), { 'r:blast': 40000, 'r:leak': 20000, 's:fireball': 15000 }),
    hp: () => player('heavy', [['s_maxHp_3', 3], ['s_armor_3', 3], ['k_armor', 1], ['k_heal', 4], ['k_shield', 3], ['h_critheal', 2]], full('leather', 'rare'), { ['w:' + G.Classes.of('heavy').gun]: 40000 }),
  };
  // the mains of a head and of hands, from a rare piece of the same leather: which one each build is for
  const MAINS = { head: ['crit', 'critd', 'skill', 'hp', 'dmg', 'elm'], hands: ['melee', 'blast', 'reload', 'cdr', 'hp', 'dmg', 'elm'] };
  const rank = {};
  for (const b in BUILDS) {
    P = BUILDS[b](); const X = IV.AW.look(P); rank[b] = {};
    for (const s in MAINS) rank[b][s] = MAINS[s].map((m) => [m, IV.score(mk(s, 'leather', 'rare', m), P, X)]).sort((x, y) => y[1] - x[1]);
    if (VERB) console.log(b.padEnd(6), 'toughness', X.lean.toFixed(2), Object.entries(rank[b]).map(([s, L]) => s + ': ' + L.map(([m, v]) => m + ' ' + v.toFixed(1)).join('  ')).join(' | '));
  }
  const top = (b, s, n) => rank[b][s].slice(0, n || 1).map((x) => x[0]), at = (b, s, m) => rank[b][s].find((x) => x[0] === m)[1];
  check(top('crit', 'head', 2).some((m) => m === 'critd' || m === 'crit'), 'crit build: a crit head first (' + top('crit', 'head', 3) + ')');
  check(top('skill', 'head')[0] === 'skill', 'skill build: skill damage first on the head (' + top('skill', 'head', 3) + ')');
  check(top('melee', 'hands')[0] === 'melee', 'melee build: melee damage first on the hands (' + top('melee', 'hands', 3) + ')');
  check(top('blast', 'hands')[0] === 'blast', 'blast build: explosion damage first on the hands (' + top('blast', 'hands', 3) + ')');
  check(top('react', 'head')[0] === 'elm', 'reaction build: mastery first on the head (' + top('react', 'head', 3) + ')');
  check(top('hp', 'head')[0] === 'hp', 'health build: health first on the head (' + top('hp', 'head', 3) + ')');
  check(at('crit', 'hands', 'melee') < at('melee', 'hands', 'melee') / 3 && at('skill', 'head', 'skill') > 3 * at('crit', 'head', 'skill'), 'what a build does not use is worth little to it');
  const leans = Object.fromEntries(Object.keys(BUILDS).map((b) => [b, IV.AW.lean(BUILDS[b]())]));
  check(leans.hp > 0.58 && leans.crit < 0.47 && Math.abs(IV.AW.lean(player('soldier', [])) - 0.5) < 1e-9, `toughness: health build ${leans.hp.toFixed(2)}, crit build ${leans.crit.toFixed(2)}, no boons 0.50`);

  // ---- the case it was made for: a crit head in cloth against a steel one with nothing in it for you ----
  P = BUILDS.crit(); const cloth = mk('head', 'cloth', 'epic', 'critd', [['crit', 5], ['dmg', 2.5], ['critd', 9]]), steel = mk('head', 'plate', 'epic', 'skill', [['coin', 4], ['luck', 4], ['melee', 8]]);
  P.equip.head = cloth; P.recalc();
  check(!IV.better(steel, cloth, P), 'crit build: the cloth hood of crits is not taken off for a steel helm of skill damage and coins');
  P = BUILDS.hp(); P.equip.head = cloth; P.recalc(); check(IV.better(steel, cloth, P), '... the health build does take the steel helm');
  P = BUILDS.hp(); { const hpl = mk('chest', 'plate', 'rare', 'hp', [['red', 1.5], ['heal', 4]]), at2 = mk('chest', 'cloth', 'rare', 'dmg', [['dmg', 2.4], ['crit', 4]]); P.equip.chest = hpl; P.recalc(); check(!IV.better(at2, hpl, P), 'health build: a plate of health stays on against a coat of damage'); }

  // ---- wear ----
  P = BUILDS.crit(); { const old = mk('chest', 'chain', 'legendary', 'hp', [['crit', 6], ['dmg', 3]], 0.3), nw = mk('chest', 'chain', 'epic', 'hp', [['crit', 5], ['dmg', 2.5]], 1); P.equip.chest = old; P.recalc();
    check(!IV.better(nw, old, P), 'a worn legendary (30%) stays on against a new epic');
    const same = mk('chest', 'chain', 'legendary', 'hp', [['crit', 6], ['dmg', 3]], 0.9); check(IV.better(same, old, P) && !IV.better(old, same, P), '... the same piece in better repair does go on');
    const kin = mk('chest', 'chain', 'legendary', 'hp', [['crit', 6], ['dmg', 3], ['coin', 1]], 0.9); check(IV.better(kin, old, P) && !IV.better(old, kin, P), '... and one with a little more in it, without the 10%');
    const less = mk('chest', 'chain', 'legendary', 'hp', [['dmg', 1]], 1); check(!IV.better(less, old, P), '... but not one whose enchantments do less for you');
    const bad = mk('chest', 'plate', 'mythic', 'hp', [['crit', 8], ['dmg', 3.5]], 0.1); check(!IV.better(bad, nw, P), 'one about to break (10%) does not go on'); }

  // ---- stars: they add to a piece's worth, and refuse nothing ----
  const D = G.save.data, star = (...L) => { D.armStars = { [G.player.cls]: L }; }, C = G.Classes;
  P = BUILDS.crit(); { const lucky = mk('feet', 'cloth', 'rare', 'luck', []), plain = mk('feet', 'cloth', 'rare', 'coin', []), iron = mk('feet', 'plate', 'epic', 'dmg', [['dmg', 3], ['crit', 5], ['red', 2]]); P.equip.feet = plain; P.recalc();
    const v = (it) => IV.score(it, P); star(); const a = v(lucky), b = v(plain); star('luck'); const c = v(lucky), d = v(plain);
    check(Math.abs(c - a - 4) < 0.01 && Math.abs(d - b) < 0.01, `luck starred: a rare main of it counts for four points more (${(c - a).toFixed(2)}), a piece without it for no more (${(d - b).toFixed(2)})`);
    P.equip.feet = lucky; P.recalc(); star(); const n0 = IV.better(plain, lucky, P); star('coin'); check(!n0 && IV.better(plain, lucky, P), 'coins starred: the boots of coins go on in place of the lucky ones (not without the star)'); star('luck');
    P.equip.feet = lucky; P.recalc(); check(IV.better(iron, lucky, P), '... and a much stronger pair still goes on in place of the lucky ones');
    P.equip.feet = iron; P.recalc(); check(!IV.better(lucky, iron, P), '... which do not come back'); }
  { P = BUILDS.crit(); const all = IV.starKinds().map((k) => k.id); star(); for (const id of all) IV.setStar(id, true); check(IV.stars().length === all.length, `any number of stars (${all.length})`);
    // (every kind there is can be told: starred, a piece of it is worth more)
    const flat = []; for (const m of G.ARMOR_MAINS) { const it = mk(m.slots[0], 'leather', 'rare', m.perEl ? { id: m.id, el: 'fire' } : m.id, []), no = mk(m.slots[0], 'leather', 'rare', m.id === 'hp' ? 'dmg' : 'hp', []), v = () => IV.score(it, P) - IV.score(no, P); star(); const x = v(); star(m.id); if (Math.abs(v() - x - 4) > 0.05) flat.push(m.id); } check(!flat.length, 'every main starred: four points for a rare one' + (flat.length ? ' - not ' + flat : '')); }
  // ---- the kinds starred are each class's own, and each has some to begin with ----
  { const kinds = new Set(IV.starKinds().map((k) => k.id)), bad = C.LIST.filter((c) => !Array.isArray(c.stars) || c.stars.length !== 4 || new Set(c.stars).size !== 4 || c.stars.some((id) => !kinds.has(id))).map((c) => c.id); check(!bad.length, 'every class begins with four kinds, all of them known' + (bad.length ? ' - not ' + bad : ''));
    P = player('mage', []); delete D.armStars; const own = C.BY.mage.stars.join(), as = (c) => { G.player.cls = c; return IV.stars().join(); };
    check(as('mage') === own && as('blade') === C.BY.blade.stars.join() && !IV.starOwn() && !Object.keys(D.armStars || {}).length, 'nothing chosen: the class\'s own, and nothing is written down'); as('mage');
    IV.setStar('luck', true); check(IV.stars().join() === own + ',luck' && IV.starOwn() && C.BY.mage.stars.join() === own, 'one more chosen: added to the class\'s own, which are left as they were');
    IV.setStar('skill', false); check(!IV.starred('skill') && IV.starred('elm') && as('blade') === C.BY.blade.stars.join(), '... one taken away; the other classes keep theirs'); as('mage');
    for (const id of IV.stars()) IV.setStar(id, false); check(IV.stars().length === 0 && IV.starOwn(), 'all taken away: none, and it stays so'); IV.starReset(); check(IV.stars().join() === own && !IV.starOwn(), '... till the class\'s own are given back');
    D.armStars = { mage: ['luck', 'gone'] }; check(as('mage') === 'luck', 'a list from before keeps what it had (a kind no longer known is left out)');
    as('blade'); D.armStars = ['luck']; const f = as('blade'), g = as('soldier'); check(f === 'luck' && g === C.BY.soldier.stars.join(), `one list for all from before goes to the class in play alone (${[f, g].join(' | ')})`);
    as('blade'); D.armStars = []; check(as('blade') === C.BY.blade.stars.join(), '... an empty one is no choice'); }
  // ---- picking up, by hand, spares ----
  P = player('soldier', [], {}); IV.changed = () => {}; IV.put = (c, it) => { c.items.push(it); return 0; }; IV.remove = (c, it) => { const i = c.items.indexOf(it); if (i >= 0) c.items.splice(i, 1); };
  const a = mk('head', 'leather', 'common', 'hp'), b = mk('head', 'plate', 'rare', 'hp'); IV.autoWear(P, a); check(P.equip.head === a, 'a bare part: it goes on'); IV.autoWear(P, b); check(P.equip.head === b && P.bag.items.includes(a) && !IV.isOff(a), 'a better one takes its place (the one taken off by itself carries no mark)');
  IV.equip(P, a, P.bag); check(P.equip.head === a && IV.isOff(b) && !IV.isOff(a), 'changed by hand: the one taken off is marked'); IV.remove(P.bag, b); check(!IV.autoWear(P, b), '... and does not go back on by itself');
  const back = IV.de(JSON.parse(JSON.stringify(IV.ser(b)))); check(IV.isOff(back), 'the mark is kept in a save'); { const t = G.save.data.armTag; G.save.data.armTag = t + 1; check(!IV.isOff(back), '... and means nothing to another player'); G.save.data.armTag = t; }
  IV.equip(P, b, null); check(!IV.isOff(b), 'put on by hand again: the mark is gone'); IV.unequip(P, 'head'); check(IV.isOff(b) && !P.equip.head && !IV.autoWear(P, b), 'taken off by hand: a bare part does not take it back either');
  P = player('soldier', [], {}); { const c = mk('feet', 'cloth', 'common', 'hp'), l = mk('feet', 'leather', 'common', 'hp'), m = mk('feet', 'plate', 'rare', 'hp'); IV.handOff(m); P.bag.items = [c, m, l]; check(IV.spareFor(P, 'feet') === l, 'a spare: the best of those not taken off by hand'); P.bag.items = [m]; check(IV.spareFor(P, 'feet') === m, '... that one when there is no other'); }
  // ---- the same armour in better repair, out of the bag, as the worn one wears down ----
  { const crit = [['crit', 6], ['dmg', 3]], set = (w, bag, off) => { P = player('soldier', [], { chest: w }); P.bag.items = bag; if (off) IV.handOff(bag[0]); return P; }, hit = (n) => { for (let i = 0; i < n; i++) IV.wear(P, 6); };
    const A = () => mk('chest', 'plate', 'common', 'heal', [], 0.28), B = (f, e, m) => mk('chest', 'plate', 'common', m || 'heal', e || [], f);
    let w = A(), o = B(0.36); set(w, [o]); hit(1); check(P.equip.chest === o && P.bag.items.includes(w) && !IV.isOff(w), 'worn 28%, the same in the bag at 36%: it goes on by itself');
    w = A(); o = B(0.3); set(w, [o]); hit(1); check(P.equip.chest === w, '... not for a difference of a few percent');
    w = A(); o = B(1); set(w, [o]); IV.setLock(P, 'chest', true); hit(3); check(P.equip.chest === w, '... nor on a locked part');
    w = A(); o = B(1); set(w, [o], true); hit(1); check(P.equip.chest === o, '... taken off by hand: still, as the two are alike');
    w = A(); o = B(1, [['coin', 2]]); set(w, [o], true); hit(12); check(P.equip.chest === w, '... but not one with other enchantments');
    w = B(0.6, crit); o = B(1); set(w, [o]); hit(12); check(P.equip.chest === w && IV.durFrac(w) < 0.55, 'the worn one has the better enchantments: it stays on, however worn');
    w = B(0.6); o = B(1, crit); set(w, [o]); hit(12); check(P.equip.chest === o, '... and the other way round the one in the bag goes on');
    w = B(0.6); o = B(1, [], 'hp'); set(w, [o]); hit(12); check(P.equip.chest === w, 'another main is another armour: left to what you pick up');
    const isOpen = G.InvUI; G.InvUI = { isOpen: () => true }; w = A(); o = B(1); set(w, [o]); hit(1); check(P.equip.chest === w, '... and nothing moves while the inventory is open'); G.InvUI = isOpen; }
  check(/防御力\+\d/.test(IV.diffText(b, a)), 'the notice names the differences: ' + IV.diffText(b, a));
  { P = BUILDS.crit(); let ms = Infinity; for (let k = 0; k < 5; k++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 40; i++) IV.better(steel, cloth, P); ms = Math.min(ms, Number(process.hrtime.bigint() - t0) / 4e7); } check(ms < 3, `one choice takes ${ms.toFixed(2)} ms`); }
} catch (e) { check(false, 'crashed: ' + (e && e.stack || e).toString().split('\n').slice(0, 5).join(' | ')); }
console.log(fails.length ? `AUTOWEAR CHECK FAILED (${fails.length})` : 'AUTOWEAR CHECK PASSED');
process.exit(fails.length ? 1 : 0);
