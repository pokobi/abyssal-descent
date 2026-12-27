'use strict';
// The set effects of the armour (js/armorset.js), checked without a browser (a second or two): the page's own scripts in a bare node vm, a
// player in given pieces, the game's clock moved by hand, and what the stats, the blows, the run and the damage taken come to.
//   node tests/armorset_check.js            (exit code 0 = all fine)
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
  G.game.run = { log: log || {} }; G.save.data.armStars = { [cls]: [] };
  P.recalc(); return P;
};
const mk = (slot, mat, rar, main, ench, dur) => { const it = { type: 'armor', id: `ar_${slot}_${mat}_${rar}`, n: 1, uid: Math.random(), main: typeof main === 'string' ? { id: main } : main, ench: (ench || []).map(([id, v]) => ({ id, v })) }; if (!G.ARMOR_BY_ID[it.id]) throw new Error('no ' + it.id); if (dur !== undefined) it.dur = dur * G.armorMaxDur(G.ARMOR_BY_ID[it.id]); return it; };
const full = (mat, rar, but) => { const o = {}; for (const s of ['head', 'chest', 'legs', 'hands', 'feet']) o[s] = mk(s, mat, rar, 'hp', []); return Object.assign(o, but || {}); };

const AS = G.ArmorSet, SL = ['head', 'chest', 'legs', 'hands', 'feet'], near = (a, b) => Math.abs(a - b) < 1e-6;
// n pieces of one material, the rest of another (null: bare)
const wear = (mat, n, rest) => { const o = {}; SL.forEach((s, i) => { o[s] = i < n ? mk(s, mat, 'rare', 'hp', []) : rest ? mk(s, rest, 'rare', 'hp', []) : null; }); return o; };
const FOES = []; G.enemies = { inRadius: () => FOES };
const at = (t) => { G.game.time = t; }, run = (sec, f) => { for (let i = 0; i < Math.round(sec / 0.05); i++) { G.game.time += 0.05; if (f) f(); AS.tick(0.05); } };
const start = (worn) => { const P = player('soldier', [], worn); P.pos = { clone: () => ({ y: 0 }) }; P.speedH = 9; P.sprinting = false; P.grounded = true; P.sliding = false; at(0); AS.reset(); AS.tick(0); return P; };
const shot = { weapon: null };

try {
  check(!!AS && AS.LIST.length === G.ARMOR_MATS.length && G.ARMOR_MATS.every((m) => AS.BY[m.id]), 'every material has its set');
  // ---- two ----
  for (const D of AS.LIST) {
    const other = D.id === 'cloth' ? 'leather' : 'cloth', one = start(wear(D.id, 1)).stats, two = start(wear(D.id, 2)).stats, k = Object.keys(D.two)[0];
    // (the two pieces' own weight and main are in both: what is over is the set's)
    const P = start(wear(D.id, 2)), w = P.statsWith(P.equip); P.equip.chest.broken = true; const b = P.statsWith(P.equip);
    check(!two.setFour && !AS.worn(wear(D.id, 1)).length && AS.worn(wear(D.id, 2)).length === 1, `${D.id}: one gives nothing, two the first line only`);
    const keep = AS.apply; AS.apply = () => {}; const bare = P.statsWith(wear(D.id, 2)); AS.apply = keep; const full2 = P.statsWith(wear(D.id, 2));
    check(near(full2[k] - bare[k], D.two[k]), `${D.id}: two give ${k} +${D.two[k]}`);
    check(AS.counts(P.equip)[D.id] === 1 && !b.setFour, `${D.id}: a broken piece does not count`);
    const mixed = P.statsWith(Object.assign(wear(D.id, 2, other))); check(!mixed.setFour, `${D.id}: two and three of another: no four`);
  }
  check(start(wear('plate', 4)).stats.setFour === AS.BY.plate.ix && start(wear('plate', 5)).stats.setFour === AS.BY.plate.ix && !start(wear('plate', 3)).stats.setFour, 'four and five make the set of four, three do not');

  // ---- 布 ----
  let P = start(wear('cloth', 4)); const v0 = P.clsMove(); P.sprinting = true;
  run(1.01); const v1 = P.clsMove(); run(1); const v2 = P.clsMove(); run(5); const v9 = P.clsMove();
  check(near(v0, 0) && near(v1, 0.1) && near(v2, 0.2) && near(v9, 0.4), `cloth: ${[v0, v1, v2, v9].map((v) => v.toFixed(2))} after 0, 1, 2 and 7 s of sprint`);
  P.sprinting = false; run(1.8); const h1 = P.clsMove(); run(0.4); check(near(h1, 0.4) && near(P.clsMove(), 0), 'cloth: held for 2 s after the run, then gone');
  P.sprinting = true; run(3.01); P.sprinting = false; P.sliding = true; run(4); check(near(P.clsMove(), 0.3), 'cloth: a slide out of the run keeps it');
  P = start(wear('cloth', 3)); P.sprinting = true; run(4); check(near(P.clsMove(), 0), 'cloth: three do nothing of it');

  // ---- 革 ----
  P = start(wear('leather', 4)); at(1);
  AS.onHit(shot, 'bullet'); AS.onHit(shot, 'bullet'); check(near(AS.critAdd(), 0.02) && near(AS.critMulAdd(), 0.04), 'leather: what lands at one moment counts once');
  for (let i = 0; i < 40; i++) { G.game.time += 0.1; AS.onHit(shot, 'bullet'); } check(near(AS.critAdd(), 0.3) && near(AS.critMulAdd(), 0.6), 'leather: at most fifteen times');
  G.game.time += 3.9; const c1 = AS.critAdd(); G.game.time += 0.2; check(near(c1, 0.3) && AS.critAdd() === 0, 'leather: gone after 4 s without a blow');
  AS.onHit(shot, 'bullet'); check(near(AS.critAdd(), 0.02), 'leather: and begun again from one'); G.game.time += 1;
  for (const [i, s] of [[{ proc: true }, 'skill'], [{}, 'dot'], [{}, 'react'], [{}, 'ally'], [{ enemy: true }, 'bullet'], [{ remote: 2 }, 'bullet']]) { G.game.time += 0.1; AS.onHit(i, s); }
  check(near(AS.critAdd(), 0.02), 'leather: burns, reactions, friends, machines and boons do not count');

  // ---- 鱗 ----
  P = start(wear('scale', 4)); at(1); const m0 = G.Elem.mastery ? AS.mastery() : 0;
  ['fire', 'fire', 'ice', 'water'].forEach((e) => AS.onElem(e, {}, 'bullet')); const m3 = AS.mastery(); ['volt', 'wind', 'earth'].forEach((e) => AS.onElem(e, {}, 'skill'));
  check(m0 === 0 && m3 === 150 && AS.mastery() === 200, `scale: ${m3} for three elements, ${AS.mastery()} at the most`);
  at(6); AS.onElem('fire', {}, 'bullet'); at(11.5); check(AS.mastery() === 50, 'scale: an element counts for 10 s');

  // ---- 鎖 ----
  P = start(wear('chain', 4)); at(1); const f = [];
  AS.onHit(shot, 'bullet'); f.push(AS.fireAdd()); for (const t of [3.05, 5.05, 9.05, 13.05, 17.05, 21.05, 25.05]) { at(t); AS.onHit(shot, 'bullet'); f.push(AS.fireAdd()); }
  check([0, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.5].every((v, i) => near(v, f[i])), `chain: ${f.map((v) => v.toFixed(2))}`);
  at(29); AS.onHurt('melee'); at(33.5); check(near(AS.fireAdd(), 0.5), 'chain: a blow taken keeps the fight going'); at(34.2); check(AS.fireAdd() === 0, 'chain: gone after 5 s of quiet');
  AS.onHurt('dot'); AS.onHurt('fall'); check(AS.fireAdd() === 0, 'chain: a burn or a fall is no fight');

  // ---- 板金 ----
  P = start(wear('plate', 4)); FOES.push({}, { ignoreCount: true }, { ally: true }, { ignoreCount: true, isTarget: true }); run(0.3);
  check(near(AS.red(), 0.16) && near(AS.meleeAdd(), 0.4), 'plate: two foes near: -16% taken, +40% melee');
  FOES.push({ ignoreCount: true, rival: true }); run(0.3); check(near(AS.red(), 0.24) && near(AS.meleeAdd(), 0.6), 'plate: the one you fight in a bout is a foe near you');
  FOES.pop(); run(0.3); check(near(AS.red(), 0.16), '... and is none once down (off the list of those that stand)');
  for (let i = 0; i < 9; i++) FOES.push({}); run(0.3); check(near(AS.red(), 0.4) && near(AS.meleeAdd(), 1), 'plate: five at the most');
  P.equip.head.broken = true; P.recalc(); check(AS.red() === 0 && AS.meleeAdd() === 0, 'plate: a piece breaks: the set of four is off at once');
  FOES.length = 0;

  // ---- the clock of a new run, and the marks on the screen ----
  P = start(wear('leather', 4)); at(500); AS.tick(0.05); AS.onHit(shot, 'bullet'); at(0); AS.tick(0.05); check(AS.critAdd() === 0, 'a new run starts from nothing');
  AS.onHit(shot, 'bullet'); check(/\+2%/.test(AS.hud()) && !/full/.test(AS.hud()), 'the chip says what there is'); at(50); check(AS.hud() === '', '... and goes with it');
  check(/ivt-set on.*ivt-set on/.test(AS.lines('leather', P.equip)) && !/ on/.test(AS.lines('plate', P.equip)), 'the card lights the lines that are on');
  // (what a piece would bring and take, before it is put on: 3 and 2 -> 4 and 1; the same material again; a broken one in its place)
  { const eq = wear('leather', 3, 'scale'), hands = mk('hands', 'leather', 'rare', 'hp', []), ks = Object.keys(eq), free = ks.find((k) => G.ARMOR_BY_ID[eq[k].id].mat === 'scale'), say = (l) => l.map((g) => g.mat + g.n).join(); hands.id = `ar_${free}_leather_rare`;
    const c = AS.change(eq, hands); check(c.was === 3 && c.now === 4 && say(c.gain) === 'leather4' && say(c.lose) === 'scale2', `a fourth of leather over one of two of scale: four comes on, two goes (${JSON.stringify(c)})`);
    const w = ks.find((k) => G.ARMOR_BY_ID[eq[k].id].mat === 'leather'), d = AS.change(eq, mk(w, 'leather', 'epic', 'hp', [])); check(d.was === 3 && d.now === 3 && !d.gain.length && !d.lose.length, 'leather for leather: nothing changes');
    const e = AS.change(Object.assign({}, eq, { [w]: Object.assign({}, eq[w], { broken: true }) }), mk(w, 'leather', 'epic', 'hp', [])); check(e.was === 2 && e.now === 3 && !e.gain.length, 'over a broken one: one more, no effect yet');
    check(AS.held(eq, 2).map((x) => x.mat + x.n).join() === 'leather3,scale2' && AS.held(eq, 1, 1).length === 1 && !AS.held({}, 1).length, 'the materials worn, the most worn first'); }
  check(!JSON.stringify(G.PLAYER_BASE).includes('setFour'), 'no new kind among the stats');

  // ---- and what goes on by itself leaves four of one material alone ----
  P = player('soldier', [], wear('cloth', 4, 'leather'));
  check(!IV.better(mk('head', 'plate', 'legendary', 'hp', []), P.equip.head, P), 'a legendary of another material does not break up four');
  check(IV.better(mk('head', 'cloth', 'legendary', 'hp', []), P.equip.head, P), '... one of the same material goes on');
  check(IV.better(mk('feet', 'plate', 'legendary', 'hp', []), P.equip.feet, P), '... and so does one on the fifth part');
  P = player('soldier', [], wear('leather', 3, 'cloth')); const X = IV.AW.look(P), s4 = IV.score(mk('hands', 'leather', 'rare', 'hp', []), P, X), s0 = IV.score(mk('hands', 'scale', 'rare', 'hp', []), P, X);
  check(s4 > s0 + 5, `the fourth piece is worth more than another of its kind (${s4.toFixed(1)} against ${s0.toFixed(1)})`);
  for (const D of AS.LIST) { P = player('soldier', [], wear(D.id, 3)); const Y = IV.AW.look(P), a = Y.stats('hands', mk('hands', D.id, 'rare', 'hp', [])), n = Object.assign({}, a, { setFour: 0 }); console.log(`     four of ${D.id.padEnd(8)} worth ${(Y.val(a) - Y.val(n)).toFixed(1)} points to a soldier with no boons`); }
} catch (e) { console.log(e); fails.push('stopped: ' + e.message); }
console.log(fails.length ? `ARMORSET CHECK FAILED (${fails.length})` : 'ARMORSET CHECK PASSED');
process.exit(fails.length ? 1 : 0);
