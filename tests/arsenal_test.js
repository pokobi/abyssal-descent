'use strict';
// 武器庫 (js/arsenal.js): the room is entered (in a field's own shell and in an underground one), its three plinths each carry a weapon;
// the three are the seed's own (the same after the room is set up again, other seeds other ones), never a ミシック or a common one, and
// over many seeds a tier above what the shops draw at that depth. One is taken by walking up and pressing the key: it comes to the hands
// (or the bag), the other two go down and cannot be taken. With no room for it nothing is taken. The gate: its weight, from area 3,
// how often it comes up and that the other rooms still do.
//   node tests/arsenal_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9893;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.debug = true; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval("window.__toasts = []; const t0 = G.ui.toastSmall; G.ui.toastSmall = (m, ...a) => { window.__toasts.push(String(m)); return t0.call(G.ui, m, ...a); }; 1");
    const waitJs = async (js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { if (await p.eval(js)) return true; await sleep(150); } return false; };
    const enter = async (field, n) => {
      await p.eval(`G.Run.field = () => '${field}'; G.game.area = ${n - 1}; G.game.transitioning = false; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.game.run.ars = null; G.game.enterArea(${n}, 'arsenal'); 1`);
      await p.until(`G.world && G.world.isRoom === 'arsenal' && !G.game.transitioning`, 60000);
      await sleep(600);
      await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); 1");
    };
    const offers = `G.Arsenal.state().offers.map((o) => o.kind + ':' + o.id).join()`;

    // ---- the room, in two fields (one open to the sky, one underground)
    let first = null;
    for (const field of ['battlefield', 'catacombs']) {
      await enter(field, 8);
      const r = await J(p, `const w = G.world, S = G.Arsenal.state(), A = w.arsenal;
        const os = S ? S.offers : [];
        return { pads: A ? A.pads.length : 0, n: os.length, kinds: os.map((o) => o.kind), models: os.map((o) => { let k = 0; o.disp.traverse((m) => { if (m.isMesh) k++; }); return k; }),
          ids: ${offers}, rec: G.game.run.ars && G.game.run.ars.ids.map((q) => q.kind + ':' + q.id).join(), gates: (w.exits || []).filter((e) => e.open).length, name: G.Areas.TYPES.arsenal && G.Areas.TYPES.arsenal.name,
          free: os.every((o) => { const s = Math.sin(o.pad.ry), c = Math.cos(o.pad.ry), x = o.pad.x + s * 1.3, z = o.pad.z + c * 1.3; return w.boxFree(x - 0.3, 0.3, z - 0.3, x + 0.3, 1.8, z + 0.3); }),
          spawn: w.boxFree(19.7, 0.3, 29.2, 20.3, 1.8, 29.8), obj: G.game.objective && /台座/.test(G.game.objective.text()) };`);
      check(r.pads === 3 && r.n === 3 && r.name === '武器庫', `${field}: the armoury is built with three plinths, each with a weapon (${r.ids})`);
      check(r.models.every((k) => k > 0), `${field}: each plinth shows its weapon's model (${r.models})`);
      check(r.kinds.includes('weapon') && r.kinds.includes('melee'), `${field}: a gun and a hand weapon at least (${r.kinds})`);
      check(r.ids === r.rec, `${field}: what the plinths show is what the run keeps`);
      check(r.gates >= 1, `${field}: its gates are open from the start`);
      // (above the dais, 0.16 high, that the plinths stand on)
      check(r.free && r.spawn, `${field}: there is room to stand before each plinth and where you come in (${r.free}, ${r.spawn})`);
      check(r.obj, `${field}: the goal line tells you to choose one`);
      if (!first) first = r.ids; else check(r.ids === first, `the same seed and area give the same three in another field (${first})`);
    }

    // ---- the seed's own: the same again, other seeds other ones; never a common or a ミシック; a tier above the shops
    const rr = await J(p, `const GM = G.game, ARS = G.Arsenal, R = G.Run, n = GM.area, s0 = GM.seed, out = {};
      out.again = JSON.stringify(ARS.roll(n)) === JSON.stringify(ARS.roll(n));
      const seen = new Set(); for (let s = 0; s < 12; s++) { GM.seed = 5000 + s * 7919; seen.add(JSON.stringify(ARS.roll(n))); } out.kinds = seen.size;
      const tier = (q) => G.RARITY[(q.kind === 'melee' ? G.MELEE_BY_ID[q.id] : G.WEAPON_BY_ID[q.id]).rarity].tier;
      const mythic = (q) => !!(q.kind === 'melee' ? G.MELEE_BY_ID[q.id] : G.WEAPON_BY_ID[q.id]).mythic;
      out.depths = {};
      for (const a of [3, 8, 15]) {
        const cnt = [0, 0, 0, 0, 0, 0]; let sum = 0, k = 0, bad = 0, three = 0, dup = 0;
        for (let s = 0; s < 300; s++) { GM.seed = 90000 + s * 104729; const q = ARS.roll(a); if (q.length === 3) three++; if (new Set(q.map((x) => x.id)).size !== q.length) dup++;
          for (const x of q) { const t = tier(x); cnt[t]++; sum += t; k++; if (t === 0 || t >= 5 || mythic(x)) bad++; } }
        // what the shops draw here (the same weights, not lifted): its mean tier
        const d = R.depthArea(a) + R.shopRarityBonus(a); let ws = 0, wt = 0;
        for (const r of G.RARITY_ORDER) { const t = G.RARITY[r].tier, x = G.rarityWeightD(r, d, 0); ws += x; wt += x * t; }
        out.depths[a] = { cnt, mean: sum / k, shop: wt / ws, bad, three, dup };
      }
      GM.seed = s0; return out;`);
    check(rr.again, 'the three are the seed\'s own (the same twice)');
    check(rr.kinds >= 8, `other seeds, other weapons (${rr.kinds} different sets in 12 seeds)`);
    for (const [a, d] of Object.entries(rr.depths)) {
      console.log(`      area ${a}: C/U/R/E/L/M ${d.cnt.join('/')}  mean tier ${d.mean.toFixed(2)} (shops ${d.shop.toFixed(2)})`);
      check(d.bad === 0, `area ${a}: never a common one or a ミシック`);
      check(d.three === 300 && d.dup === 0, `area ${a}: always three, never the same one twice`);
      check(d.mean > d.shop + 0.5, `area ${a}: a tier above the shops (${d.mean.toFixed(2)} against ${d.shop.toFixed(2)})`);
    }
    check(rr.depths[15].mean > rr.depths[3].mean, 'deeper, better');

    // ---- set up again (as on a restart of the area, with what you carried then): the same three
    const re = await J(p, `const GM = G.game, ids = ${offers}; GM.run.ars = null; G.Arsenal.setup('arsenal'); return { a: ids, b: ${offers}, took: GM.run.ars.took };`);
    check(re.b === re.a && re.took === -1, `the room set up again shows the same three (${re.b})`);

    // ---- walk up to the gun's plinth and press the key: it is yours, the other two go down
    const pre = await J(p, `const P = G.player, S = G.Arsenal.state(), o = S.offers.find((q) => q.kind === 'weapon');
      P.weapons.length = 1; P.wIdx = 0; P.wOrder = null; G.weapons.order(); P.bag.items = []; G.Inv.changed(P.bag);
      const s = Math.sin(o.pad.ry), c = Math.cos(o.pad.ry); P.pos.set(o.pad.x + s * 1.3, 0.2, o.pad.z + c * 1.3); P.vel.set(0, 0, 0);
      return { i: o.i, id: o.id, nw: P.weapons.length, slots: P.stats.weaponSlots };`);
    await sleep(400);
    await p.eval(`(() => { const P = G.player, o = G.Arsenal.state().offers.find((q) => q.i === ${pre.i}), c = G.camera.position, dx = o.pos.x - c.x, dy = o.pos.y - c.y, dz = o.pos.z - c.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); })(); 1`);
    await sleep(400);
    const risen = await p.eval(`G.Arsenal.state().offers.find((q) => q.i === ${pre.i}).up > 0.5`);
    check(risen, 'the plinth you stand at lifts its weapon to you');
    await p.eval('G.input.pressed[G.BIND.interact[0]] = true; 1');
    const took = await waitJs(`G.game.run.ars.took === ${pre.i}`, 4000);
    check(took, 'walking up and pressing the key takes it');
    if (!took) await p.eval(`G.Arsenal.take(${pre.i}); 1`);
    const hand = await waitJs("G.CastAnim.busy() && G.CastAnim.current().id === 'arsenal_take'", 1500);
    check(hand, 'the hand reaches out and takes it');
    const got = await waitJs('G.game.run.ars.got', 8000);
    await sleep(2600);
    const after = await J(p, `const P = G.player, S = G.Arsenal.state(), GM = G.game;
      return { got: GM.run.ars.got, has: P.weapons.some((w) => w.id === '${pre.id}'), nw: P.weapons.length, again: S.offers.filter((o) => o.i !== ${pre.i}).map((o) => G.Arsenal.take(o.i)),
        down: S.offers.every((o) => o.sink >= 1 && o.shut >= 1), shown: S.offers.find((o) => o.i === ${pre.i}).disp.visible, obj: /受け取った/.test(GM.objective.text()) };`);
    check(got && after.has && after.nw === pre.nw + 1, `the gun is in your hands (${pre.id}, ${pre.nw} -> ${after.nw} guns)`);
    check(after.again.every((x) => x === false), 'the other two cannot be taken after it');
    check(after.down && !after.shown, 'every cradle has gone down and its hatches are shut; the taken weapon left its cradle');
    check(after.obj, 'the goal line says it was taken');
    await p.eval("G.game.run.ars = null; G.Arsenal.setup('arsenal'); 1");

    // ---- no room: hands full and the bag full -> nothing taken; with room in the bag -> into the bag
    const full = await J(p, `const P = G.player, IV = G.Inv, S = G.Arsenal.state(), o = S.offers[0];
      const ids = S.offers.map((q) => q.id);
      while (P.weapons.length < P.stats.weaponSlots) { const x = G.WEAPONS.find((w) => w.id !== 'starter' && !ids.includes(w.id) && !P.weapons.some((pw) => pw.id === w.id)); P.weapons.push(G.weapons.make(x.id)); }
      G.weapons.order();
      const m = G.MELEE.find((x) => !G.isDefaultMelee(x.id) && !ids.includes(x.id)); P.melee = G.weapons.makeMelee(m.id);
      P.bag.items = []; IV.changed(P.bag);
      while (IV.findSpot(P.bag, IV.make('valuable', G.VALUABLES[0].id, 1))) IV.put(P.bag, IV.make('valuable', G.VALUABLES[0].id, 1));
      window.__toasts.length = 0;
      const r = G.Arsenal.take(o.i);
      return { r, took: G.game.run.ars.took, toast: window.__toasts.join(' | '), nw: P.weapons.length, kind: o.kind, id: o.id, i: o.i };`);
    check(full.r === false && full.took === -1 && /空きがない/.test(full.toast), `hands and bag full: nothing is taken, it says so (${full.toast})`);
    const bag = await J(p, `const P = G.player, IV = G.Inv; P.bag.items = []; IV.changed(P.bag); return { r: G.Arsenal.take(${full.i}) };`);
    const bagGot = await waitJs('G.game.run.ars.got', 8000);
    const inBag = await J(p, `const P = G.player; return { bag: P.bag.items.some((o) => o.id === '${full.id}'), nw: P.weapons.length, mel: P.melee && P.melee.id };`);
    check(bag.r && bagGot && inBag.bag && inBag.nw === full.nw, `with room in the bag it goes into the bag (${full.kind}:${full.id})`);

    // ---- the gate
    const gw = await J(p, `const AR = G.Areas, GM = G.game, T = AR.TYPES, out = { w: T.arsenal.w, min: T.arsenal.min, room: AR.ROOMS.includes('arsenal') };
      const seed0 = GM.seed, kinds = Object.keys(T).filter((k) => k !== 'boss' && k !== 'auction'), cnt = {}; for (const k of kinds) cnt[k] = 0;
      let early = 0;
      for (let s = 0; s < 400; s++) { GM.seed = 3000 + s * 7919; GM.run.gateSeen = { _from: 2 }; if (AR.rollGates(2).includes('arsenal')) early++;
        for (const a of [4, 9, 16]) { GM.run.gateSeen = { _from: 2 }; for (const k of AR.rollGates(a)) if (cnt[k] !== undefined) cnt[k]++; } }
      GM.seed = seed0; out.early = early; out.cnt = cnt; return out;`);
    console.log('      gates in 1200 draws (areas 4, 9, 16): ' + Object.entries(gw.cnt).filter(([, v]) => v > 0).map(([k, v]) => k + ' ' + v).join(', '));
    check(gw.w === 1 && gw.min === 3 && gw.room, `the gate's weight ${gw.w}, from area ${gw.min}`);
    check(gw.early === 0, 'never offered before area 3');
    check(gw.cnt.arsenal > 40 && gw.cnt.arsenal < 500, `offered now and then (${gw.cnt.arsenal} of 1200 draws)`);
    check(['forge', 'dojo', 'shop', 'vault', 'shrine'].every((k) => gw.cnt[k] === undefined || gw.cnt[k] > 20), 'the other rooms still come up');

    check(p.errs.length === 0, 'no errors on the page' + (p.errs.length ? ': ' + p.errs.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nARSENAL TEST FAILED (${fails.length})` : '\nARSENAL TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
