'use strict';
// The run plan's numbers (foe cap, strength, depth, coin income): eased across segment boundaries instead of jumping, and untouched where they were fine.
// Plain node: runplan.js only needs a G to hang itself on (and the number curves, nums.js).
global.G = {};
require('../js/nums.js');
require('../js/runplan.js');
const R = G.Run;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };

// the numbers before the easing, for comparison
const old = {
  cap: (n) => R.def().segs[R.seg(n)][1],
  mul: (n) => { const m = R.baseMul(), s = R.seg(n); return m <= 1 ? m : Math.pow(m, s === 0 ? 0.35 : s === 1 ? 0.85 : 1); },
  depth: (n) => { const D = R.def(), s = R.seg(n); return R.cur.id === 'easy' ? Math.floor(n * 0.6) : n + (D.depth[s] || 0) + (R.cur.id === 'extra' ? 2 * R.cur.lv : 0); },
};
const fHp = (L) => G.Nums.foeHp(L);
// the total toughness of the foes an area brings: foes allowed (cap) x one foe's health (area-based part x the segment multiplier)
const threat = (cap, mul, n) => cap(n) * fHp(n - 1) * mul(n);
const skip = (n) => R.isBoss(n) || R.isPrep(n); // (no foes of this kind there)

const modes = [['easy', 0], ['normal', 0], ['hard', 0], ['extra', 1], ['extra', 5], ['extra', 10], ['extra', 11]];
for (const [id, lv] of modes) {
  R.set(id, lv); const name = R.label();
  const N = R.areas();
  // 1. the first five areas are exactly what they were
  let same = true;
  for (let n = 1; n <= 5; n++) if (R.cap(n) !== old.cap(n) || Math.abs(R.mul(n) - old.mul(n)) > 1e-9 || R.depthArea(n) !== old.depth(n)) same = false;
  check(same, `${name}: areas 1-5 are untouched`);
  // 2. the guardians keep their own per-segment strength
  let boss = true;
  for (let n = R.CYCLE; n <= N; n += R.CYCLE) if (Math.abs(R.bossHpMul(n) - old.mul(n) * R.stiff('boss')[R.seg(n)]) > 1e-9) boss = false;
  check(boss, `${name}: the guardians' strength is the plain step, times what its segment is stiffened by`);
  // 3. no big step between the foe areas that follow each other (the preparation area and the guardian bring no ordinary foes, so area 5 is followed by area 8)
  const foes = []; for (let n = 1; n <= N; n++) if (!skip(n)) foes.push(n);
  const worst = (cap, mul) => { let w = 0, at = 0, wc = 0, ac = 0; for (let i = 1; i < foes.length; i++) { const r = threat(cap, mul, foes[i]) / threat(cap, mul, foes[i - 1]); const cross = foes[i] - foes[i - 1] > 1; if (cross) { if (r > wc) { wc = r; ac = foes[i]; } } else if (r > w) { w = r; at = foes[i]; } } return { w, at, wc, ac }; };
  const o = worst(old.cap, old.mul), c = worst(R.cap, R.mul);
  console.log(`     ${name}: growth between neighbouring areas ${o.w.toFixed(2)} (area ${o.at}) -> ${c.w.toFixed(2)} (area ${c.at}); after a guardian ${o.wc.toFixed(2)} (area ${o.ac}) -> ${c.wc.toFixed(2)} (area ${c.ac})`);
  const ow = Math.max(o.w, o.wc), cw = Math.max(c.w, c.wc);
  if (id === 'extra') check(cw < ow * 0.5, `${name}: the biggest step is less than half of what it was (${ow.toFixed(2)} -> ${cw.toFixed(2)})`);
  else {
    check(c.w <= (id === 'hard' ? 1.4 : 1.3), `${name}: no area brings more than ${id === 'hard' ? 40 : 30}% over the one before`);
    check(c.wc <= 1.55 && c.wc <= o.wc * 0.7, `${name}: and after a guardian at most 55% and well below what it was (${o.wc.toFixed(2)} -> ${c.wc.toFixed(2)})`);
  }
  // 4. depth only ever climbs, never faster than 2 per area, and never past what the plain plan reaches
  let mono = true, fast = true, over = true;
  for (let n = 2; n <= N; n++) { const d = R.depthArea(n) - R.depthArea(n - 1); if (d < 0) mono = false; if (d > (id === 'extra' ? 5 : 4) && id !== 'easy') fast = false; }
  for (let n = 1; n <= N; n++) if (R.depthArea(n) > old.depth(n)) over = false;
  check(mono && fast, `${name}: the depth climbs steadily (${Array.from({ length: N }, (_, i) => R.depthArea(i + 1)).join(' ')})`);
  check(over, `${name}: and never runs ahead of the old plan`);
  check(R.depthArea(N) === old.depth(N) || id === 'easy', `${name}: and arrives at the same depth by the end (${R.depthArea(N)} / ${old.depth(N)})`);
}
// the cap itself
R.set('normal', 0);
console.log('     normal cap by area: ' + Array.from({ length: 21 }, (_, i) => R.cap(i + 1).toFixed(1)).join(' '));
check(R.cap(1) === 3 && R.cap(5) === 3 && R.cap(12) === 5 && R.cap(19) === 7 && R.cap(8) < 3.6, 'normal: cap is 3 for the first 5 areas, 5 by area 12, 7 by area 19, and only a little over 3 at area 8');
{ let up = true; for (let n = 2; n <= 21; n++) if (R.cap(n) < R.cap(n - 1)) up = false; check(up, 'normal: the cap never goes down'); }
// coin income: lean early on easy / normal and hard's first segment, nothing in extra
R.set('normal', 0);
check(Math.abs(R.incomeMul(1) - 1.8) < 1e-9 && Math.abs(R.incomeMul(14) - 1.2) < 1e-9 && R.incomeMul(21) === 1.2, 'normal: coins x1.8 at area 1 down to x1.2 from area 14');
R.set('easy', 0); check(Math.abs(R.incomeMul(1) - 1.8) < 1e-9, 'easy: the same as normal');
R.set('hard', 0);
check(Math.abs(R.incomeMul(1) - 1.5) < 1e-9 && Math.abs(R.incomeMul(7) - 1) < 1e-9 && R.incomeMul(8) === 1 && R.incomeMul(20) === 1, 'hard: x1.5 at area 1, x1 from area 7 on (no extra coins where gold items are rich)');
R.set('extra', 3); check(R.incomeMul(1) === 1 && R.incomeMul(10) === 1, 'extra: no extra coins');
// shop rarity
R.set('normal', 0);
check(R.shopRarityBonus(1) === 10 && R.shopRarityBonus(6) === 10 && R.shopRarityBonus(11) === 5 && R.shopRarityBonus(16) === 0 && R.shopRarityBonus(30) === 0, 'normal: shops judge rarity 10 deeper in the first fields, fading out by area 16');
R.set('hard', 0); check(R.shopRarityBonus(1) === 0, 'hard: no bonus'); R.set('extra', 1); check(R.shopRarityBonus(1) === 0, 'extra: no bonus');

// "cleared": a harder clear counts every easier difficulty as cleared, read from the save as it is (nothing written for the ones below)
{
  const save = (clears) => { G.save = { data: { records: { clears }, extraLv: 0 }, write() {} }; return clears; };
  const all = ['easy', 'normal', 'hard', 'extra1', 'extra2', 'extra3', 'extra4'];
  const seen = () => all.filter((k) => R.cleared(k)).join(',');
  save({});
  check(seen() === '' && !R.cleared('extra') && R.maxExtra() === 0 && !R.unlocked('extra', 1) && R.topExtra() === 0, 'nothing cleared: none counts, extra closed');
  check(Object.keys(R.clearView()).length === 0, 'nothing cleared: the view is empty');
  save({ hard: 1 });
  check(seen() === 'easy,normal,hard' && !R.cleared('extra') && R.maxExtra() === 1 && R.unlocked('extra', 1) && !R.unlocked('extra', 2), `hard only: easy and normal count too, extra 1 opens (${seen()})`);
  { const v = R.clearView(); check(v.easy === 0 && v.normal === 0 && v.hard === 1 && !('extra1' in v), 'hard only: the view keeps the real count, 0 for the ones passed'); }
  const c = save({ extra3: 2 });
  check(seen() === 'easy,normal,hard,extra1,extra2,extra3' && R.cleared('extra') && R.topExtra() === 3 && R.maxExtra() === 4, `extra 3 only: everything below counts, extra 4 opens (${seen()})`);
  check(JSON.stringify(c) === '{"extra3":2}', 'nothing is written for the ones below');
  // the first-clear reward: none for a difficulty a harder clear already passed; a real first clear above still is one
  R.set('normal', 0); check(R.markClear() === false && c.normal === 1, 'normal cleared after extra 3: not a first clear, counted');
  R.set('extra', 4); check(R.markClear() === true && G.save.data.extraLv === 5, 'extra 4 cleared after extra 3: a first clear, extra 5 picked next');
  // a class's own clears read the same way
  check(R.cleared('hard', { extra1: 1 }) && !R.cleared('extra2', { extra1: 1 }) && R.topExtra({ hard: 3 }) === 0, 'a given set of clears (a class\'s) reads the same way');
  R.set('normal', 0);
}

// the extra's three difficulties (display only): one ladder of lv 1-11 inside, shown as extra 1-5 / nightmare 1-5 / abyss
{
  const L = (lv) => R.look({ id: 'extra', lv });
  const names = Array.from({ length: 11 }, (_, i) => R.label({ id: 'extra', lv: i + 1 })).join(',');
  check(names === 'エクストラ1,エクストラ2,エクストラ3,エクストラ4,エクストラ5,ナイトメア1,ナイトメア2,ナイトメア3,ナイトメア4,ナイトメア5,アビス', 'the names: ' + names);
  check([1, 5, 6, 10, 11].map((lv) => L(lv).t + ':' + L(lv).n + ':' + L(lv).crowns).join() === '1:1:1,1:5:1,2:1:2,2:5:2,3:0:3', 'R.look: difficulty, level within it, crowns');
  check(R.look({ id: 'hard', lv: 0 }).t === 0 && R.look({ id: 'hard', lv: 0 }).label === 'ハード' && R.look({ id: 'hard', lv: 0 }).crowns === 0, 'R.look off the extra: its own name, no crowns');
  check([1, 5, 6, 10, 11].map((lv) => R.bossCount(undefined, { id: 'extra', lv })).join() === '1,1,2,2,3' && R.bossCount(21, { id: 'extra', lv: 11 }) === 3, 'guardians at once: 1 (lv 1-5), 2 (lv 6-10), 3 (lv 11) - the crowns');
  R.set('extra', 14); const top = R.cur.lv; R.set('extra', 11); const k11 = R.key();
  check(top === 11 && k11 === 'extra11' && R.ORDER[R.ORDER.length - 1] === 'extra11', 'R.set stops at 11; the save key stays extraN (' + k11 + ')');
  // lv 11 is lv 10's curves one step further (no formula of its own): the numbers the report gives
  const at = (lv) => { R.set('extra', lv); return { base: R.baseMul(), off: R.lvOff(), depth: R.depthArea(21) }; };
  const a9 = at(9), a10 = at(10), a11 = at(11);
  check(Math.abs(a11.base / a10.base - 1.15) < 1e-9 && a11.off - a10.off === 7 && a11.depth - a10.depth === 2, `lv 11 = the same curves: x${a9.base.toFixed(2)} / x${a10.base.toFixed(2)} / x${a11.base.toFixed(2)}, level +${a9.off} / +${a10.off} / +${a11.off}, depth ${a9.depth} / ${a10.depth} / ${a11.depth}`);
  const save = (clears) => { G.save = { data: { records: { clears }, extraLv: 0 }, write() {} }; return clears; };
  save({ extra10: 1 }); check(R.maxExtra() === 11 && R.unlocked('extra', 11), 'lv 10 (nightmare 5) cleared: the abyss opens');
  save({ extra9: 1 }); check(R.maxExtra() === 10 && !R.unlocked('extra', 11), 'lv 9 cleared: up to lv 10, the abyss shut');
  save({ extra11: 1 }); check(R.maxExtra() === 11 && R.cleared('extra10'), 'the abyss cleared: nothing past it');
  save({}); R.set('extra', 10); check(R.markClear() === true && G.save.data.extraLv === 11, 'lv 10 cleared for the first time: the abyss picked next');
  save({}); R.set('extra', 11); R.markClear(); check(G.save.data.extraLv === 0, 'the abyss cleared: no level past it to pick');
  R.set('normal', 0);
}

console.log(fails.length ? `\nRUN PLAN TEST FAILED (${fails.length})` : '\nRUN PLAN TEST PASSED');
process.exit(fails.length ? 1 : 0);
