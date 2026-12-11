'use strict';
// Attachments (属性コア first) never vanish when they change place: bought over one already on, a melee weapon bought (the one in hand
// traded in with its core), a weapon given up at the transmutation hall, moved by hand with the bag full, a weapon's parts taken off.
// A part taken off goes into the bag (never onto another weapon by itself), at your feet when the bag is full.
// And the rule of the automatic fitting stays: a part picked up goes onto a free socket only (gun 1, gun 2, a core the melee weapon),
// never in place of one already on.
//   node tests/att_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9984;

const PAGE = `window.T = {
  // every attachment the player has anywhere: on the guns, the melee weapon, in the bag (and on weapons in it), on the ground, waiting
  all() {
    const P = G.player, IV = G.Inv, out = [];
    const ofW = (pre, atts) => { for (const k in atts || {}) if (atts[k]) out.push(pre + atts[k]); };
    for (const w of P.weapons) ofW('w:', w.atts);
    if (P.melee) ofW('m:', P.melee.atts);
    for (const c of IV.pcs(P)) for (const o of c.items) { if (o.type === 'att') out.push('b:' + o.id); if (o.gun) ofW('bw:', o.gun.atts); }
    for (const g of IV.ground) { if (g.it.type === 'att') out.push('g:' + g.it.id); if (g.it.gun) ofW('gw:', g.it.gun.atts); }
    for (const o of P.over || []) if (o.type === 'att') out.push('o:' + o.id);
    return out.sort();
  },
  ids(a) { return a.map((s) => s.slice(s.indexOf(':') + 1)).sort().join(','); },
  where(id) { return T.all().filter((s) => s.endsWith(':' + id)); },
  gun(core) { const d = G.WEAPONS.filter((x) => !x.el && !x.mythic && x.id !== 'starter' && G.attOk(G.ATT_BY_ID.c_fire, x))[T._g++ % 3]; const w = G.weapons.make(d.id); if (core) w.atts.core = core; w.ver++; return w; },
  _g: 0,
  melee(core) { const d = G.MELEE.find((x) => !x.el && !x.mythic && x.id !== (G.BARE_MELEE || 'fists') && G.attOk(G.ATT_BY_ID.c_fire, x)); const m = G.weapons.makeMelee(d.id); if (core) m.atts.core = core; return m; },
  set(guns, melee, fill) {
    const P = G.player, IV = G.Inv;
    P.weapons = guns; P.wIdx = 0; P.wOrder = null; P.meleeMode = false; G.weapons.order(); if (guns.length) G.weapons.equip(false);
    P.melee = melee || G.weapons.makeMelee(G.BARE_MELEE || 'fists');
    P.bag.items = []; P.over = []; IV.changed(P.bag);
    for (const g of IV.ground.slice()) IV.unground(g);
    if (fill) while (IV.findSpot(P.bag, IV.make('valuable', G.VALUABLES[0].id, 1))) IV.put(P.bag, IV.make('valuable', G.VALUABLES[0].id, 1));
    G.game.run.coins = 100000; G.ui.clearScreen(); G.game.state = 'playing';
    return T.all();
  },
  offer(kind, obj) { const P = G.player; return { kind, obj, price: 0, free: true, pos: P.pos.clone(), slot: { y: P.pos.y }, mesh: new THREE.Group() }; },
  buy(kind, obj) { G.ui.clearScreen(); G.game.state = 'playing'; G.game.buyOffer(T.offer(kind, obj)); },
};
1`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    await p.eval(PAGE);
    let r;

    // 1. a melee weapon bought at the shop: the one in hand is traded in, its 属性コア comes off into the bag (not onto the free gun socket)
    r = await J(p, `const b = T.set([T.gun(null)], T.melee('c_water'), false);
      T.buy('melee', G.MELEE.find((x) => x.id !== G.player.melee.id && !x.el && !x.mythic && x.id !== (G.BARE_MELEE || 'fists')));
      return { b, a: T.all(), melee: G.player.melee.id };`);
    check(r.a.includes('b:c_water'), `shop melee bought: the old melee weapon's 水の属性コア is in the bag (${r.b.join(' ')} -> ${r.a.join(' ')})`);

    // 2. a 属性コア bought onto the only weapon that takes it, the same core already on: the one bought goes into the bag (it was lost)
    r = await J(p, `const b = T.set([T.gun('c_fire')], null, false); T.buy('attachment', G.ATT_BY_ID.c_fire); return { b, a: T.all() };`);
    check(T_ids(r.a) === 'c_fire,c_fire' && r.a.includes('w:c_fire') && r.a.includes('b:c_fire'), `shop core bought over the same core: one on the gun, the one bought in the bag (${r.a.join(' ')})`);

    // 3. a different core bought: the one taken off goes into the bag
    r = await J(p, `const b = T.set([T.gun('c_fire')], null, false); T.buy('attachment', G.ATT_BY_ID.c_ice); return { b, a: T.all() };`);
    check(r.a.includes('w:c_ice') && r.a.includes('b:c_fire') && r.a.length === 2, `shop core swapped: 氷 on the gun, the 炎 taken off in the bag (${r.a.join(' ')})`);
    // ... with the bag full: at your feet, not lost
    r = await J(p, `const b = T.set([T.gun('c_fire')], null, true); T.buy('attachment', G.ATT_BY_ID.c_ice); return { b, a: T.all() };`);
    check(r.a.includes('w:c_ice') && r.a.includes('g:c_fire'), `shop core swapped with the bag full: the 炎 taken off lies at your feet (${r.a.join(' ')})`);

    // 4. a gun's parts taken off (traded in / given up): into the bag, not onto the other gun's free socket
    r = await J(p, `const g1 = T.gun('c_volt'), g2 = T.gun(null); const b = T.set([g1, g2], null, false); G.game.stashAtts(g1); return { b, a: T.all() };`);
    check(r.a.includes('b:c_volt') && !r.a.includes('w:c_volt'), `a gun's parts taken off go into the bag, not onto the other gun (${r.a.join(' ')})`);

    // 5. the transmutation hall: the melee weapon in hand and one in the bag given as materials give back their cores
    r = await J(p, `T.set([T.gun(null)], T.melee('c_wind'), false);
      const P = G.player, IV = G.Inv, it = G.game.meleeItem(T.melee('c_earth')); IV.put(P.bag, it);
      const L = G.Areas.alchItems(), a = L.find((x) => x.uid === 'wep:melee'), b = L.find((x) => x.uid === 'bagw:' + it.uid);
      if (!a || !b) return { miss: true, list: L.map((x) => x.uid) };
      a.consume(); b.consume(); return { a: T.all() };`);
    check(!r.miss && r.a.includes('b:c_wind') && r.a.includes('b:c_earth'), `transmutation: the melee weapons given (in hand, in the bag) give back their cores (${JSON.stringify(r)})`);

    // 6. moved by hand with the bag full: from the bag onto a gun with a core on - the one taken off goes where the new one lay
    r = await J(p, `const b = T.set([T.gun('c_fire')], null, true); const P = G.player, IV = G.Inv;
      P.bag.items.pop(); IV.give(P, 'att', 'c_ice', 1); const b2 = T.all();
      const ok = G.game.moveAtt('c_ice', 'stash', P.weapons[0]); return { ok, b2, a: T.all() };`);
    check(r.ok && T_ids(r.a) === T_ids(r.b2) && r.a.includes('w:c_ice') && r.a.includes('b:c_fire'), `bag full, a core from the bag onto a gun: the old core in the bag in its place (${r.b2.join(' ')} -> ${r.a.join(' ')})`);
    // ... gun to gun, the old one back onto the gun it came from
    r = await J(p, `const g1 = T.gun('c_fire'), g2 = T.gun('c_water'); const b = T.set([g1, g2], T.melee('c_volt'), true);
      const ok1 = G.game.moveAtt('c_fire', g1, g2), ok2 = G.game.moveAtt('c_volt', G.player.melee, g1); return { ok: ok1 && ok2, b, a: T.all() };`);
    check(r.ok && T_ids(r.a) === T_ids(r.b), `bag full, cores moved between weapons: none lost (${r.b.join(' ')} -> ${r.a.join(' ')})`);
    // ... two of the same core in the bag, one moved: still two
    r = await J(p, `const b0 = T.set([T.gun('c_ice')], null, false); const P = G.player, IV = G.Inv;
      IV.give(P, 'att', 'c_fire', 1); IV.give(P, 'att', 'c_fire', 1); const b = T.all();
      G.game.moveAtt('c_fire', 'stash', P.weapons[0]); return { b, a: T.all() };`);
    check(T_ids(r.a) === T_ids(r.b) && r.a.filter((s) => s.endsWith('c_fire')).length === 2, `two of one core, one moved onto a gun: none lost (${r.b.join(' ')} -> ${r.a.join(' ')})`);

    // 7. the automatic fitting as it is: a core picked up goes onto a free socket only (gun 1 first), never in place of one on
    r = await J(p, `T.set([T.gun('c_fire'), T.gun(null)], T.melee(null), false); const P = G.player, IV = G.Inv;
      IV.give(P, 'att', 'c_ice', 1); const one = T.all(); IV.give(P, 'att', 'c_volt', 1); const two = T.all(); IV.give(P, 'att', 'c_water', 1);
      return { one, two, a: T.all(), g1: P.weapons[0].atts.core, g2: P.weapons[1].atts.core, m: P.melee.atts.core };`);
    check(r.g1 === 'c_fire' && r.g2 === 'c_ice' && r.m === 'c_volt' && r.a.includes('b:c_water'), `a core picked up: gun 2's free socket, then the melee weapon's, then the bag; the 炎 on gun 1 stays (${r.a.join(' ')})`);

    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nATT TEST FAILED (${fails.length})` : '\nATT TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
function T_ids(a) { return a.map((s) => s.slice(s.indexOf(':') + 1)).sort().join(','); }
