'use strict';
// The armourer's box as a re-roll to a kind of one's own choosing (js/forge.js FG.choices, FG.aim; js/nuishop.js), with no page: what each slot
// of every piece can be made, that it becomes that and nothing else changes, what is used up and when, and the button on the screens of re-rolls.
//   node tests/aim_check.js
const { G, P, ...H } = require('./headless/game.js'), FG = G.Forge, IV = G.Inv;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  P.cls = 'soldier'; H.enter(H.area(1, 'combat', H.keys[0], 7)); P.resetRun(); G.game.state = 'playing';
  const key = (e) => JSON.stringify(e), wrong = []; let n = 0, few = 99, many = 0;
  for (const d of G.ARMOR) for (let i = -1; i < (G.ENCH_SLOTS[d.rarity] || 0); i++) {
    const at = i < 0 ? 'm' : i, base = IV.makeArmor(d.id), L = FG.choices(base, at); few = Math.min(few, L.length); many = Math.max(many, L.length);
    if (new Set(L.map((c) => key(c.o))).size !== L.length || L.some((c) => !c.name || !/^\+\d/.test(c.txt))) wrong.push(d.id + ' list');
    for (const c of L) {
      const it = Object.assign({}, base, { main: Object.assign({}, base.main), ench: base.ench.map((e) => Object.assign({}, e)) }), r = FG.aim(it, at, c.o); n++;
      if (!r || r.id !== c.o.id || (c.o.el && r.el !== c.o.el) || it.rr !== 1) wrong.push(`${d.id} ${at} ${c.o.id}`);
      if (at !== 'm') { const [lo, hi] = G.enchantBand(G.ENCHANT_BY_ID[r.id], d.rarity); if (r.v < lo || r.v > hi || key(it.main) !== key(base.main) || it.ench.some((e, k) => k !== at && key(e) !== key(base.ench[k]))) wrong.push(`${d.id} ${at} ${c.o.id} rest`); }
      else if (it.ench.some((e, k) => key(e) !== key(base.ench[k]) && !G.enchClash(it.main, base.ench[k]))) wrong.push(`${d.id} m ${c.o.id} rest`);
      const ids = it.ench.map((e) => e.id); if (new Set(ids).size !== ids.length || it.ench.some((e) => G.enchClash(it.main, e))) wrong.push(`${d.id} ${at} ${c.o.id} twice`);
    }
  }
  check(n > 1000 && !wrong.length, `${n} choices on ${G.ARMOR.length} pieces (${few} to ${many} a slot): each becomes what was chosen, the rest stays ${wrong.slice(0, 5).join(', ')}`);

  // the screen, its page caught before it is built
  let page = null, drops = [], pick = null; const NS = G.NuShop, el = { querySelectorAll: () => page.body.match(/data-aim="\d+"/g) ? page.body.match(/data-aim="\d+"/g).map((_, k) => ({ dataset: { aim: String(k) } })) : [], querySelector: () => null, isConnected: true };
  NS.page = (id, o) => { page = o; return el; }; G.NUI.picks = (s, o) => (pick = o, { press() {}, sel: () => [] }); if (G.ForgeRoom) G.ForgeRoom.strike = () => {}; G.game.resume = () => { drops.push('shut'); };
  const press = (sel, v) => page.click({ target: { closest: (q) => (q === `[data-${sel}]` ? { dataset: { [sel]: v }, disabled: false } : null) } });
  const d = G.ARMOR.find((a) => a.rarity === 'epic' && a.slot === 'chest'), fresh = (f) => { P.bag.items = []; const it = IV.makeArmor(d.id); it.dur = Math.round(IV.durMax(it) * f); IV.put(P.bag, it); return it; }, boxes = () => IV.count(P.bag, 'item', 'u_toolbox'), addBox = () => P.addItem('u_toolbox', 1);
  G.ui.quickGuard = () => true; G.game.run.coins = 0;
  let it = fresh(0.4); FG.open('ench'); check(!/data-act="aim"/.test(page.body), 'the workshop without a box: no such button');
  for (const [nm, open] of [['workshop', () => FG.open('ench')], ['hall', () => FG.open('ench', null, { mul: 1.5 })], ['stand', () => FG.standReroll({ price: 100 }, () => drops.push('bought'))]]) {
    it = fresh(0.4); addBox(); addBox(); drops = []; open(); press('slot', '1');
    check(/data-act="aim"/.test(page.body) && /×2/.test(page.body), `${nm}: the button, with how many there are`);
    press('act', 'aim'); const k = +(page.body.match(/data-aim="(\d+)"/g) || []).length, was = key(it.ench);
    check(k === FG.choices(it, 1).length && boxes() === 2 && page.close === '戻る', `${nm}: ${k} kinds to choose from, nothing used yet`);
    page.leave(); check(boxes() === 2 && key(it.ench) === was && !drops.length && page.close !== '戻る', `${nm}: gone back from, nothing used`);
    press('act', 'aim'); const c = FG.choices(it, 1)[3]; pick.take([3]);
    check(it.ench[1].id === c.o.id && boxes() === 1 && G.game.run.coins === 0 && IV.durFrac(it) > 0.99 && !drops.length, `${nm}: ${c.name} chosen: one box less, no coin, the piece whole, the stand not bought`);
  }
  it = fresh(1); addBox(); drops = []; FG.boxReroll(it, () => drops.push('done'), () => drops.push('back')); press('slot', 'm');
  check(/data-act="aim"/.test(page.body) && !/data-act="roll"/.test(page.body), 'the box in hand: only the choosing'); press('act', 'aim'); { const c = FG.choices(it, 'm')[0]; pick.take([0]); check(it.main.id === c.o.id && drops.join() === 'done,back', 'the box in hand: the main made what was chosen, back to the bag'); }
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
