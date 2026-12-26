'use strict';
// The numbers of the wear of weapons, checked without a browser (some seconds): the page's own scripts in a bare node vm.
//   js/durability.js: what a foe costs, whose weapon it is, what does not wear, half the damage at nothing left and all of it at 1%, the
//     warnings said once, mending, what the workbench asks (by area), what a worn weapon sells for;
//   js/chest.js + levelgen.js: how often each kind of chest, the weapon in it (how often, how worn, none mythic), the rest
//     of the chest as it was without it, as many numbers drawn from the area's seed as ever;
//   js/hunt.js: the coins of the elite hunt.
//   node tests/durability_check.js            (exit code 0 = all fine)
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
// (game.js keeps the player it made at the start in a variable of its own: here it is the one made below)
const src = (f) => { const s = read('js/' + f + '.js'); return f === 'game' ? s.replace('GM.price = function (base, noVisits) {', '$& P = G.player;') : s; };
for (const f of FILES) { try { vm.runInContext(src(f), ctx, { filename: 'js/' + f + '.js', timeout: 8000 }); } catch (e) { /* (a script that wants a real page) */ } }
const G = ctx.G, IV = G.Inv, W = G.weapons, DU = G.Dur, CH = G.Chest, fails = [], said = [];
const check = (ok, what) => { if (!ok) fails.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-9);

// ---- a player with two guns and a blade, in a run ----
G.save = { data: { settings: {}, armStars: [], records: {}, codex: {} }, write() {}, mark() {} };
G.sfx = stub(); G.fx = stub(); G.Meta = null;
G.ui = { toastSmall: (s) => said.push(s), toast: (s) => said.push(s), feed() {}, refreshWeapon() {}, refreshItems() {} };
G.WearLook = { shot() {}, ahead() {} }; W.wearShow = () => {};
const GM = G.game;
const Pl = G.Player || (G.player && G.player.constructor), P = Object.create(Pl.prototype), C = G.Classes.of('soldier');
Object.assign(P, { cls: 'soldier', buffs: new Map(), temps: new Map(), permMaxHp: 0, hp: 100, skills: [null], perks: [], wIdx: 0, meleeMode: false, spec: {}, equip: { head: null, chest: null, legs: null, hands: null, feet: null } });
G.player = P;

try {
  GM.run = { log: {}, coins: 1e6, buffs: {}, shopVisits: 4 }; GM.time = 0; GM.seed = 7; GM.area = 1; GM.state = 'playing'; GM.yieldK = 1;
  P.recalc(); P.weapons = [W.make('a_ranger'), W.make('b_triad')]; P.melee = W.makeMelee('m_katana'); P.skills = [{ id: C.ult, lv: 1 }, { id: C.skill, lv: 1 }]; P.recalc();
  P.bag = IV.container(6, 5, 'x', 'bag');
  const gun = P.weapons[0], foe = { maxHp: 200, hp: 200 };
  // (what one blow takes off a weapon)
  const cost = (w, e, dealt, info) => { DU.set(w, 1); DU.wear(e, dealt, info, G.RunLog.key(info, info.src)); const k = 1 - W.durOf(w); DU.set(w, 1); return k; };
  const shot = { src: 'bullet', weapon: gun };

  // ---- what a foe costs ----
  check(DU.LOSS.foe === 0.015 && DU.LOSS.strong === 0.05 && DU.LOSS.boss === 0.15 && DU.BROKEN === 0.5, 'a foe 1.5%, a great foe 5%, a guardian 15%; broken: half');
  check(near(cost(gun, foe, 200, shot), 0.015) && near(cost(gun, foe, 50, shot), 0.015 / 4) && near(cost(gun, foe, 5000, shot), 0.015), 'by what it takes off its health, no more than the whole of it');
  { const keep = G.bosses.ownerOf; let b = { maxHp: 9000, hpPart: 1 }; G.bosses.ownerOf = () => b; const e = { multiPart: true, boss: true, maxHp: 9000 };
    const one = cost(gun, e, 9000, shot); b = { maxHp: 9000, hpPart: 0.5 }; const two = cost(gun, e, 9000, shot); b = { maxHp: 9000, hu: {} }; const hu = cost(gun, e, 9000, shot); G.bosses.ownerOf = keep;
    check(near(one, 0.15) && near(two, 0.075) && near(hu, 0.05), `a guardian ${one.toFixed(3)}, one of two ${two.toFixed(3)}, one of the elite hunt ${hu.toFixed(3)}`); }
  check([{ src: 'skill', sk: 'dash' }, { src: 'dot', elem: 'fire' }, { src: 'explosion', grenade: true, gid: 'g_frag' }].every((i) => cost(gun, foe, 200, i) === 0), 'a skill, a burn and a thrown thing wear nothing');
  check(cost(P.melee, foe, 200, { src: 'melee', proc: true, noWear: true }) === 0 && ['abilities', 'ultimates'].every((f) => /noWear: true/.test(read('js/' + f + '.js'))), 'nor do a skill\'s shadows and the giant\'s throw and rift, done with the weapon\'s damage');
  check(near(cost(P.melee, foe, 200, { src: 'melee' }), 0.015) && W.durOf(gun) === 1, 'a blade\'s blow wears the blade, not the gun');
  GM.yieldK = 0.4; check(near(cost(gun, foe, 200, shot), 0.006), 'an area of many more foes: less by its own share'); GM.yieldK = 1;
  GM.bout = true; check(cost(gun, foe, 200, shot) === 0, 'a match between players wears nothing'); GM.bout = false;
  check(cost(gun, { maxHp: 200, lobbyDummy: true }, 200, shot) === 0, 'a dummy of the hall wears nothing');
  { const b = G.BUFF_BY_ID.e_upkeep; check(b && b.name === '手入れ' && b.rarity === 'uncommon' && b.max === 2 && b.mods.armWear === 0.2, 'the boon: uncommon, a fifth less, twice');
    P.stats.armWear = 0.4; const k = cost(gun, foe, 200, shot); P.stats.armWear = 0; check(near(k, 0.009), `... twice: ${k}`); }
  { let n = 0; DU.set(gun, 1); while (W.durOf(gun) > 0 && n < 500) { DU.wear(foe, 200, shot, 'w:a_ranger'); n++; } check(n === 67, `a new gun is broken after ${n} foes`); DU.set(gun, 1); }

  // ---- taken on the guard: a whole gauge of it 3% of the hand weapon, none of the gun (the real melee.js guardAbsorb) ----
  { const m = P.melee, g = m.def.guard, k = (f) => { DU.set(m, 1); f(); const v = 1 - W.durOf(m); DU.set(m, 1); return v; };
    check(DU.GUARD === 0.03 && near(k(() => DU.guard(1)), 0.03) && near(k(() => DU.guard(0.5)), 0.015) && near(k(() => DU.guard(9)), 0.03) && k(() => DU.guard(0)) === 0 && W.durOf(gun) === 1, 'a whole gauge of the guard: 3% of the blade, half of it half');
    P.stats.armWear = 0.4; check(near(k(() => DU.guard(1)), 0.018), 'less with the boon'); P.stats.armWear = 0;
    GM.bout = true; check(k(() => DU.guard(1)) === 0, 'nothing in a match between players'); GM.bout = false; GM.run.lobby = true; check(k(() => DU.guard(1)) === 0, 'nor in the hall'); GM.run.lobby = false;
    const was = P.melee; P.melee = W.makeMelee(G.BARE_MELEE || 'fists'); let e = ''; try { DU.guard(1); } catch (x) { e = String(x); } check(!e && P.melee.dur === undefined, 'bare hands do not wear'); P.melee = was;
    said.length = 0; DU.set(m, 0.01); DU.guard(1); check(W.durOf(m) === 0 && said.length === 1 && /破損/.test(said[0]), `broken on the guard, it is said (${said.join()})`); DU.guard(1); check(said.length === 1, '... once'); DU.set(m, 1); said.length = 0;
    check(/G\.Dur\.guard\(cut \/ pool\)/.test(read('js/melee.js')) && Array.isArray(g), 'the guard says how much of its gauge a blow took'); }

  // ---- nothing in between ----
  { const v = (k) => { DU.set(gun, k); return W.gunView(gun).hit; }, full = v(1), one = v(0.01), none = v(0); GM.bout = true; const bout = v(0); GM.bout = false;
    check(one === full && near(none, full / 2, 1e-6) && bout === full, `a gun: ${full} whole, ${one} at 1%, ${none} broken`);
    const m = (k) => { DU.set(P.melee, k); return W.meleeView(P.melee).dmg; }, a = m(1), b = m(0.01), c = m(0); check(a === b && near(c, a / 2, 1e-6), `a blade: ${a} whole, ${b} at 1%, ${c} broken`); DU.set(P.melee, 1); }
  said.length = 0; DU.set(gun, 0.23); for (let i = 0; i < 20; i++) DU.wear(foe, 200, shot, 'w:a_ranger');
  check(said.length === 2 && /耐久\d+%/.test(said[0]) && /破損　威力-50%/.test(said[1]), `the warnings, once each (${said.join(' / ')})`);
  check(W.durInfo({ dur: 0.001 }).pct === 1 && W.durInfo({ dur: 0 }).text === '破損' && W.durInfo({}).pct === 100, 'with anything left never 0%; nothing written down: whole');

  // ---- mending ----
  DU.set(gun, 0.5); check(near(DU.mend(gun, 0.3), 0.3) && near(W.durOf(gun), 0.8) && near(DU.mend(gun, 0.3), 0.2) && !('dur' in gun), 'mended by a share, no further than whole');
  check(G.ITEM_BY_ID.u_repair && G.ITEM_BY_ID.u_repair.data.arm === 0.3, 'a repair kit: 30% of a weapon');
  { const o = G.ITEM_BY_ID.u_gunoil; check(o && o.rarity === 'rare' && o.price === 180, 'the gun oil: rare, 180 coins');
    const it = IV.make('item', 'u_gunoil', 2), kit = IV.make('item', 'u_repair', 1); check(o.kit && !IV.specOf(it) && IV.isArmKit(it) && !IV.isRepairKit(it) && IV.isArmKit(kit) && !IV.isArmKit(IV.make('item', 'u_toolbox', 1)), 'the gun oil: a bag tool for weapons, in no pocket');
    DU.set(gun, 0.5); const t = { w: gun, def: gun.def }; check(near(DU.kitTo(t, it), 0.7) && near(DU.kitTo(t, kit), 0.8), 'what a weapon would be mended to: 50% to 70% by the oil, to 80% by the kit');
    IV.put(P.bag, it); const b = P.bag.items.find((x) => x.id === 'u_gunoil'), g1 = DU.useKit(t, b, P.bag); DU.set(gun, 0.9); const g2 = DU.kitTo(t, b), g3 = DU.useKit(t, b, P.bag), g4 = DU.useKit(t, kit, P.bag);
    check(near(g1, 0.2) && g2 === 1 && near(g3, 0.1) && !P.bag.items.some((x) => x.id === 'u_gunoil') && g4 === -1 && kit.n === 1, `the oil used: +20%, then no further than whole; none spent on a whole one (${[g1, g2, g3, g4].map((x) => +x.toFixed(2))})`); }

  // ---- the workbench ----
  { const plain = { common: 900, uncommon: 1350, rare: 2000, epic: 2900, legendary: 4100 }, R = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
    // (a gun of a kind that costs nothing over its rarity's price)
    const arch = G.WEAPONS.find((x) => x.rarity === 'common' && x.price === plain.common), d = (r) => (r === 'common' ? arch : G.armAt(arch, r));
    check(R.every((r) => G.armPriceOf(d(r)) === plain[r]), `the price of a ${arch.name} by its rarity (${R.map((r) => G.armPriceOf(d(r)))})`);
    const deep = (a) => 1 + 0.03 * (a - 1);
    const fix = (r, a, k) => { GM.area = a; return DU.fixCost({ dur: k }, d(r)); };
    check([6, 13, 20].every((a) => R.every((r) => near(fix(r, a, 0.25), plain[r] * 0.4 * 0.75 * deep(a), 6))) && fix('rare', 6, 1) === 0 && fix('common', 1, 0.999) === 10, `mending: 40% of the price for all of it, by what is missing (a rare one at 25%, area 13: ${fix('rare', 13, 0.25)})`);
    const up = (r, a, k) => { GM.area = a; const w = W.make(arch.id); w.def = d(r); DU.set(w, k); return DU.upCost({ def: w.def, w, kind: 'gun' }); };
    // (what was agreed on, 12/25: about 2,600 / 4,600 / 6,700 / 11,000)
    const U4 = [up('common', 6, 0.5), up('uncommon', 13, 0.5), up('rare', 13, 0.5), up('epic', 20, 0.5)];
    check(U4.every((v, i) => near(v, [2600, 4600, 6700, 11000][i], [2600, 4600, 6700, 11000][i] * 0.05)), `one rarity up: ${U4.join(' / ')}`);
    const w = W.make(arch.id), whole = G.Pawn.weaponValue(w); const q = [0.5, 0].map((k) => { DU.set(w, k); return G.Pawn.weaponValue(w) / whole; });
    check(near(q[0], 0.6, 0.01) && near(q[1], 0.2, 0.01), `a worn one sells for ${q.map((x) => Math.round(x * 100) + '%')} at half and at nothing`); }

  // ---- the kinds of chest ----
  for (const a of [1, 10, 20]) {
    const n = [0, 0, 0], r = new G.RNG(5 + a), N = 20000; for (let i = 0; i < N; i++) n[G.LevelGen.chestTier(r, a)]++;
    check(near(n[2] / N, 0.02 + a * 0.0015, 0.005) && near(n[1] / N, 0.2, 0.015), `area ${a}: old, fine, ornate ${n.map((v) => (v / N * 100).toFixed(1) + '%').join(' / ')}`);
  }
  { const a = new G.RNG(9), b = new G.RNG(9); for (let i = 0; i < 3000; i++) { G.LevelGen.chestTier(a, 7); if (!b.chance(0.108)) b.chance(0.3); } check(a.next() === b.next(), 'as many numbers drawn from the area\'s seed as before'); }

  // ---- the weapon in it ----
  const at = (x, z, tier) => ({ type: 'chest', tier, pos: { x, y: 0.5, z, clone() { return this; } } }), arms = (c) => c.items.filter((o) => IV.isArm(o));
  { const n = [0, 0, 0], N = 1500; let lo = 1, hi = 0, bad = 0, epic = 0, dead = 0, all = 0;
    for (let s = 0; s < N; s++) { GM.seed = s * 7 + 1; GM.area = 1 + s % 21;
      for (const t of [0, 1, 2]) { GM.run = { coins: 0, log: {} }; CH.enter(GM.area); const c = CH.fill(at(s % 50, t * 9, t)), L = arms(c); n[t] += L.length;
        for (const o of L) { const k = W.durOf(o), d = IV.def(o); all++; if (k <= 0) dead++; else lo = Math.min(lo, k); hi = Math.max(hi, k); if (d.rarity === 'mythic' || G.RARITY[d.rarity].tier < t) bad++; }
        if (t === 2 && G.RARITY[IV.def(c.items[0]).rarity].tier < 3) epic++; } }
    check(near(n[0] / N, 0.12, 0.03) && near(n[1] / N, 0.3, 0.04) && near(n[2] / N, 0.7, 0.04), `a weapon in ${n.map((v) => (v / N * 100).toFixed(1) + '%').join(' / ')} of them`);
    check(lo >= 0.01 && lo < 0.03 && hi <= 0.3 && hi > 0.28 && near(dead / all, 0.3, 0.03) && !bad && !epic, `worn (${(dead / all * 100).toFixed(1)}% of them broken, the others ${lo.toFixed(2)} to ${hi.toFixed(2)} left), none mythic, none under its chest's rarity; an ornate one starts with an epic`); }
  { let n = 0, m = 0; GM.seed = 5; GM.run = { log: {} }; for (let a = 1; a <= 7; a++) { GM.area = a; CH.enter(a); for (let i = 0; i < 25; i++) n += arms(CH.fill(at(i, a, 1))).length; }
    GM.area = 8; CH.enter(8); for (let i = 0; i < 40; i++) m += arms(CH.fill(at(i, 8, 0))).length;
    check(n > 35 && n < 71 && m > 0, `no end to them in a stretch: ${n} in 175 fine ones, ${m} in 40 plain ones`); }
  { let same = true; const keep = CH.ARM, sig = (c) => c.items.filter((o) => !IV.isArm(o)).map((o) => o.type + o.id + (o.n || 1)).join(); GM.seed = 77; GM.area = 5;
    for (let i = 0; i < 120; i++) { GM.run = { log: {} }; const a = sig(CH.fill(at(i, 3, i % 3))); CH.ARM = [0, 0, 0]; GM.run = { log: {} }; const b = sig(CH.fill(at(i, 3, i % 3))); CH.ARM = keep; if (a !== b) same = false; }
    check(same, 'what else is in a chest is the same with the weapon and without'); }
  check(CH.COIN.slice(0, 3).join() === '1.4,3,8', `the coins of a chest x${CH.COIN.slice(0, 3)}`);

  // ---- the elite hunt ----
  { const H = G.Hunt, keep = H.plan; const pay = (a, n) => { H.plan = { list: Array(n).fill(0) }; return H.payOf(a) * n; }; const p = [pay(3, 2), pay(10, 2), pay(17, 3)]; H.plan = keep;
    check(p.map(Math.round).join() === '1200,1700,2500', `an elite area pays ${p.map(Math.round)} for all of its foes`); }
} catch (e) { check(false, 'ran to the end: ' + (e && e.stack || e)); }
console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASSED');
process.exitCode = fails.length ? 1 : 0;
