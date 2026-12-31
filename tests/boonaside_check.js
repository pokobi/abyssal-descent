'use strict';
// A boon's cards put aside and brought back (js/game.js: GM.boonAway, boonBack, boonGate, offerBuffs), with no page: that part of game.js is
// run by itself on small stand-ins. The same cards and the same price of a reroll come back, one bought meanwhile is not among them, the
// gate opens them, they last through a save, and one paid for can lie aside beside the area's own.
//   node tests/boonaside_check.js
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../js/game.js'), 'utf8').replace(/\r/g, '');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found: ' + (i < 0 ? a : b)); return src.slice(i, j); };
const part = cut('  // a boon paid for at an event or a shrine', '  GM.clearArea = clearArea;') + cut('  GM.buffPool = function', '  // ---------------- shop ----------------');
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
let clock = 1000; const performance = { now: () => clock }, timers = []; const setTimeout = (f, ms) => { timers.push([clock + (ms || 0), f]); };
const pass = (ms) => { const end = clock + ms; for (;;) { const k = timers.map((t, i) => [t[0], i]).filter((t) => t[0] <= end).sort((a, b) => a[0] - b[0])[0]; if (!k) break; clock = Math.max(clock, k[0]); timers.splice(k[1], 1)[0][1](); } clock = end; };
class RNG { constructor(s) { this.s = s >>> 0; } next() { this.s = (this.s + 0x6D2B79F5) >>> 0; let t = this.s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } }
const U = { hashStr: (s) => { let h = 7; for (const c of s) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h; }, weighted: (l, w, r) => { let t = l.reduce((a, x) => a + w(x), 0) * r(); for (const x of l) { t -= w(x); if (t <= 0) return x; } return l[l.length - 1]; } };
const RAR = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'], BUFFS = Array.from({ length: 60 }, (_, i) => ({ id: 'b' + i, name: 'b' + i, icon: '', rarity: RAR[i % 6], cat: i % 5 ? 'offense' : 'defense', max: 1 }));
const P = { skills: [], buffs: new Map(), stats: { luck: 0, buffChoices: 3 }, has: () => false, addBuff(id) { this.buffs.set(id, (this.buffs.get(id) || 0) + 1); } }, I = { exitLock() {} };
let shown = null, foes = 0, back = 0; const nop = () => {};
const GM = { run: { coins: 1e5 }, seed: 5, area: 3, areaCleared: true, state: 'playing', price: (x) => x, resume() { this.state = 'playing'; shown = null; } };
const G = { game: GM, world: {}, RNG, BUFFS, BIND: { inventory: ['KeyB'], status: ['Tab'] }, RARITY_ORDER: RAR, RARITY: Object.fromEntries(RAR.map((r, i) => [r, { tier: i }])), rarityWeight: () => 1, buffNeedOk: () => true, isTech: () => false, enemies: { aliveCount: () => foes }, Tome: { back: () => back++ },
  sfx: { ui: nop, coins: nop }, ui: { waits: [], buffSelect: (c, o) => { shown = { ids: c.map((b) => b.id), c, o }; }, toast: nop, toastSmall: nop, itemCard: nop } };
new Function('GM', 'G', 'P', 'U', 'I', 'performance', 'setTimeout', part)(GM, G, P, U, I, performance, setTimeout);
const ids = () => (shown ? shown.ids.join() : '-');
const win = (reward) => { GM.rewardPending = { reward, a: GM.area, n: GM.area }; GM.giveReward(GM.rewardPending); };

win('buff'); const c0 = ids();
check(shown && shown.ids.length === 3 && !!shown.o.onAway, 'the cards come up of themselves, with the button that puts them aside');
shown.o.onReroll(); shown.o.onReroll(); const c1 = ids(), cost = shown.o.reroll.cost, coins = GM.run.coins;
check(c1 !== c0 && cost === 400 && coins === 1e5 - 200, `one free reroll and one paid (${cost} the next)`);
shown.o.onAway(); check(!shown && GM.state === 'playing' && GM.boonAway().length === 1 && !!GM.rewardPending, 'put aside: play goes on, the boon owed still');
GM.giveReward(GM.rewardPending); pass(5000); check(!shown, 'nothing brings them up by itself');
check(GM.boonBack() && ids() === c1 && shown.o.reroll.cost === cost && GM.run.coins === coins && !GM.boonAway().length, 'brought back: the same cards, the same price of a reroll');
const bought = shown.c[1]; shown.o.onAway(); P.addBuff(bought.id); GM.boonBack();
check(shown.ids.length === 3 && !shown.ids.includes(bought.id) && shown.ids[0] === c1.split(',')[0] && shown.ids[2] === c1.split(',')[2] && new Set(shown.ids).size === 3, `one bought at the stall: another in its place (${ids()})`);
const now = ids(); shown.o.onAway(); pass(2000);
check(GM.boonGate() && back === 1 && ids() === now, 'a gate stepped into: kept back, the cards up');
shown.o.onAway(); check(GM.boonGate() && !shown, 'put aside again there: not up again at once'); pass(1500); check(GM.boonGate() && !!shown, 'stepped into later: up again');
const saved = JSON.parse(JSON.stringify(GM.rewardPending)); shown.o.onAway(); const n0 = GM.run.boonN;
GM.offerPaid('boost'); const paid = ids();
check(shown && paid !== now && !!shown.o.onAway, 'one paid for meanwhile has cards of its own'); shown.o.onAway();
check(GM.boonAway().length === 2 && GM.paidDue().k === 'boost', 'both lie aside'); const due = JSON.parse(JSON.stringify(GM.paidDue()));
GM.offerPaid('boost'); check(!shown.o.onAway, 'a second one paid for is chosen at once'); shown.o.onPick(shown.c[0]); check(GM.boonAway().length === 2 && !!GM.paidDue(), 'and the first is there still');
GM.boonBack(); check(ids() === paid, 'the last put away comes back first'); shown.o.onPick(shown.c[0]);
check(!GM.paidDue() && GM.boonAway().length === 1, 'chosen: gone'); GM.boonBack(); shown.o.onPick(shown.c[0]);
check(!GM.rewardPending && !GM.boonAway().length && !GM.boonGate() && GM.run.boonN > n0, 'and the area\'s own: nothing owed, the gate free');

// a page closed with them aside
for (const id of [...P.buffs.keys()]) P.buffs.delete(id); G.world = {}; GM.state = 'playing';
GM.rewardPending = null; win('buff'); shown.o.onReroll(); const s1 = ids(); shown.o.onAway(); const rp = JSON.parse(JSON.stringify(GM.rewardPending));
G.world = {}; GM.rewardPending = rp; GM.giveReward(rp); check(ids() === s1 && shown.o.reroll.free === 0, 'saved and taken up again: the same cards, the free reroll used');
shown.o.onPick(shown.c[0]);
G.world = {}; GM._boonUp = null; GM.paidBack(due); pass(3000); check(!!shown && !!GM.paidDue(), 'one paid for likewise comes up again'); shown.o.onPick(shown.c[0]);
// a guest's own things as the host keeps them (js/coop/core.js K.mine): what the cards hang on goes along
{ const core = fs.readFileSync(path.join(__dirname, '../js/coop/core.js'), 'utf8'), m = core.match(/ rp: rp \? (\{[^}]*\}) : null/);
  G.world = {}; GM.run.boonN = 40; win('buff'); shown.o.onReroll(); const g1 = ids(), gc = shown.o.reroll.cost; shown.o.onAway();
  const kept = JSON.parse(JSON.stringify(new Function('rp', 'return ' + m[1])(GM.rewardPending)));
  G.world = {}; GM.rewardPending = kept; GM.giveReward(kept);
  check(ids() === g1 && shown.o.reroll.cost === gc && shown.o.reroll.free === 0 && !!shown.o.onAway, "a guest cut off and back: the same cards, the same price, the button still there"); shown.o.onPick(shown.c[0]); }
// two in a row
win('double'); const d1 = ids(); shown.o.onAway(); GM.boonBack(); shown.o.onPick(shown.c[0]); pass(1000); check(shown && ids() !== d1 && shown.o.step[0] === 2 && !!shown.o.onAway, 'the second of two comes up, and can be put aside too'); shown.o.onPick(shown.c[0]);
check(!GM.rewardPending, 'both chosen');
// where it cannot
foes = 2; win('buff'); check(!shown.o.onAway, 'with foes about: no button'); shown.o.onPick(shown.c[0]); foes = 0;
GM.rewardPending = { reward: 'buff', a: 2 }; GM.giveReward(GM.rewardPending); check(!shown.o.onAway, 'one carried in from the area before: no button'); shown.o.onPick(shown.c[0]);
void saved; void now; console.log(bad ? `BOONASIDE CHECK FAILED (${bad})` : 'BOONASIDE CHECK PASSED'); process.exit(bad ? 1 : 0);
