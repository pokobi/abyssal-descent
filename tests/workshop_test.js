'use strict';
// The merchant's hall as a round hall (levelgen.js LG.shop): its two workshops and its turned stalls.
//  - the stock: three weapons, five skills, three attachments, three consumables, five armour pieces, five boons - and never the
//    enchantment re-roll or the skill tome: those are the hall's workshops now, outside the stock
//  - the workshops ask 1.5 times their own rooms' prices (the re-roll the forge's, the tome the training hall's), each use still raising
//    it as the room's own does; used as often as you like; the restock leaves them where they are and as they are
//  - "continue" with the mid-area save: the workshops where they were, the wares bought still gone
//  - the turned stalls stop you where they are drawn and nowhere else (no wall you cannot see), and the middle is open to walk through
//   node tests/workshop_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9852;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval("setInterval(() => { if (G.game.state === 'paused' || G.game.state === 'resuming') G.game.state = 'playing'; }, 100); 1");   // (headless: no pointer lock)
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify(${js})`));
    await p.eval("(() => { G.ui.clearScreen(); G.game.state = 'playing'; G.game.run.freeArea = -1; G.game.rewardPending = null; G.game.transitioning = false; G.game.area = 5; G.game.enterArea(6, 'shop'); return 1; })()");
    await p.until("G.game.stage === 'shop' && !!G.game.shop && G.game.shop.offers.length > 10", 30000);
    await sleep(600);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // 1. the stock, over many restocks: each stall its own count, no re-roll and no tome on any stand
    const st = await J(`(() => {
      const GM = G.game, S = GM.shop, w = S.w, zone = (i) => (i <= 2 ? 'arms' : i <= 7 ? 'skill' : i <= 10 ? 'attachment' : i <= 13 ? 'item' : i <= 18 ? 'armor' : 'buff');
      const bad = [], r0 = S.rerolls;
      for (let k = 0; k < 25; k++) {
        S.rerolls = r0 + k; GM.fillShop();
        const n = {}; for (const o of S.offers) { const z = zone(w.shopSlots.indexOf(o.slot)); n[z] = (n[z] || 0) + 1; if (o.kind === 'forge' || o.kind === 'tome') bad.push(o.kind); }
        const want = { arms: 3, skill: 5, attachment: 3, item: 3, armor: 5, buff: 5 };
        for (const z in want) if (n[z] !== want[z]) bad.push(z + ' ' + n[z]);
      }
      S.rerolls = r0; GM.fillShop();
      return { slots: w.shopSlots.length, bad: bad.slice(0, 6) };
    })()`);
    check(st.slots === 24 && !st.bad.length, `the stock: 24 stands, 3/5/3/3/5/5 by stall, no re-roll or tome among them (${st.slots} stands) ${st.bad.join(', ')}`);

    // 2. the prices: 1.5 times the rooms' own, each use raising them as the rooms do
    await p.eval("(() => { const P = G.player, it = G.Inv.makeArmor('ar_chest_plate_legendary'); P.equip.chest = it; P.recalc(); window.__it = it; P.skills[1] = G.abilities.makeSlot('dash'); P.skills[1].lv = 0; G.game.run.coins = 999999; return 1; })()");
    const pr = await J(`(() => { const GM = G.game, FG = G.Forge, AR = G.Areas, it = window.__it, d = G.ARMOR_BY_ID[it.id];
      it.rr = 2; const room = FG.rerollCost(it), ws = FG.rerollCost(it, GM.WS_MUL), want = GM.price(G.REROLL_BASE[d.rarity] * Math.pow(1.5, 2) * 1.5, true); it.rr = 0;
      const t = GM.wsTomeTargets().find((x) => x.s && x.s.id === 'dash'), roomT = AR.skillLvCost(t.lv), wantT = GM.price(AR.SKILL_BASE * Math.pow(1.25, t.lv) * 1.5);
      return { room, ws, want, tome: t.cost, roomT, wantT, mul: GM.WS_MUL, label: GM.wsLabel('forge') }; })()`);
    console.log('      ' + JSON.stringify(pr));
    check(pr.mul === 1.5 && pr.ws === pr.want && Math.abs(pr.ws / pr.room - 1.5) < 0.05, `the re-roll workshop: 1.5 times the forge's price for the same piece (${pr.ws} / the forge ${pr.room})`);
    check(pr.tome === pr.wantT && Math.abs(pr.tome / pr.roomT - 1.5) < 0.05, `the skill workshop: 1.5 times the training hall's price for the same level (${pr.tome} / the hall ${pr.roomT})`);

    // 3. as often as you like: the re-roll three times on one piece (each 1.5x the one before), the tome three times on one skill
    const rr = await J(`(() => { const GM = G.game, FG = G.Forge, it = window.__it, run = GM.run, paid = [];
      for (let k = 0; k < 3; k++) { const c0 = run.coins, want = FG.rerollCost(it, GM.WS_MUL), cands = FG.roll(it, 0, GM.WS_MUL); paid.push([c0 - run.coins, want, cands ? cands.length : 0]); if (cands && cands[0]) FG.apply(it, 0, cands[0]); }
      return { paid, rr: it.rr }; })()`);
    const rrOk = rr.rr === 3 && rr.paid.every((x) => x[0] === x[1] && x[2] === 3) && rr.paid[1][0] > rr.paid[0][0] && rr.paid[2][0] > rr.paid[1][0];
    check(rrOk, `the re-roll workshop three times on one piece, each dearer as at the forge (${JSON.stringify(rr.paid)})`);
    // (the screen itself: the workshop's, the enchantments only)
    await p.eval("(() => { G.ui.clearScreen(); G.game.state = 'playing'; G.game.useWorkshop('forge'); return 1; })()"); await sleep(300);
    const fs = await J("(() => { const r = document.querySelector('#screens .fg-panel'); return { open: !!r, roll: !!document.getElementById('fg-roll'), tabs: document.querySelectorAll('#screens .fg-tabs .pw-tab').length }; })()");
    check(fs.open && fs.tabs === 0, `the re-roll workshop opens the forge's screen as the hall's workshop: no repair tab (${JSON.stringify(fs)})`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    const tomeUse = async () => {
      await p.eval("(() => { G.ui.clearScreen(); G.game.state = 'playing'; G.game.useWorkshop('tome'); return 1; })()"); await sleep(250);
      return J(`(() => { const c = [...document.querySelectorAll('#screens .choice')].find((x) => x.textContent.includes(G.player.skills[1].def.name)); if (!c) return { found: false, n: document.querySelectorAll('#screens .choice').length };
        const c0 = G.game.run.coins, lv0 = G.player.skills[1].lv || 0, want = G.game.wsTomeTargets().find((x) => x.i === 1).cost; c.click();
        return { found: true, paid: c0 - G.game.run.coins, want, lv: G.player.skills[1].lv, lv0 }; })()`);
    };
    const tu = []; for (let k = 0; k < 3; k++) { tu.push(await tomeUse()); await sleep(200); }
    console.log('      ' + JSON.stringify(tu));
    check(tu.every((x) => x.found && x.paid === x.want && x.lv === x.lv0 + 1) && tu[2].paid > tu[0].paid, `the skill workshop three times on one skill, a level each, each dearer as at the training hall (${tu.map((x) => x.paid).join(', ')})`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // 4. the restock leaves the workshops alone: where they are, their tags, their prices
    const before = await J("({ ws: Object.fromEntries(Object.entries(G.world.workshop).map(([k, v]) => [k, [v.x, v.y, v.z]])), bench: [G.world.benchPos.x, G.world.benchPos.z], tags: G.game.shop.wsTags.length, f: G.game.wsLabel('forge'), t: G.game.wsLabel('tome') })");
    await p.eval("(() => { const S = G.game.shop; for (let k = 0; k < 3; k++) { S.rerolls++; G.game.fillShop(); } return 1; })()");
    const after = await J("({ ws: Object.fromEntries(Object.entries(G.world.workshop).map(([k, v]) => [k, [v.x, v.y, v.z]])), bench: [G.world.benchPos.x, G.world.benchPos.z], tags: G.game.shop.wsTags.length, f: G.game.wsLabel('forge'), t: G.game.wsLabel('tome'), any: G.game.shop.offers.some((o) => o.kind === 'forge' || o.kind === 'tome') })");
    check(JSON.stringify(before.ws) === JSON.stringify(after.ws) && before.tags === 2 && after.tags === 2 && before.f === after.f && before.t === after.t && !after.any, `three restocks: the workshops where they were, their tags and prices as they were (${before.f} / ${before.t})`);
    const t4 = await tomeUse();
    check(t4.found && t4.paid === t4.want, 'and still used after them');
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // 5. "continue" with the mid-area save: the workshops where they were, the wares bought still gone
    const sold = await J(`(() => { const GM = G.game, S = GM.shop, out = [];
      for (const k of ['item', 'buff']) { const o = S.offers.find((x) => !x.sold && x.kind === k && !x.free); if (!o) continue; GM.run.coins = 999999; G.ui.clearScreen(); GM.state = 'playing'; GM.buyOffer(o); if (o.sold) out.push(G.world.shopSlots.indexOf(o.slot)); }
      G.ui.clearScreen(); GM.state = 'playing'; return out; })()`);
    await sleep(1600);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.MidSave.tick(); 1");
    await p.eval("G.game.continueRun(1); 1"); await sleep(3500);
    await p.until("G.game.stage === 'shop' && !!G.game.shop && G.game.shop.offers.length > 10", 20000).catch(() => {});
    await sleep(800);
    const back = await J(`({ ws: G.world.workshop && Object.fromEntries(Object.entries(G.world.workshop).map(([k, v]) => [k, [v.x, v.y, v.z]])), bench: G.world.benchPos && [G.world.benchPos.x, G.world.benchPos.z], tags: G.game.shop && G.game.shop.wsTags ? G.game.shop.wsTags.length : 0,
      sold: G.game.shop.offers.filter((o) => o.sold).map((o) => G.world.shopSlots.indexOf(o.slot)), hidden: G.game.shop.offers.filter((o) => o.sold).every((o) => !o.mesh || !o.mesh.visible || o.mesh.children.every((c) => !c.visible || c === o.disp)) })`);
    check(sold.length >= 1 && sold.every((i) => back.sold.includes(i)) && back.hidden, `"continue": the wares bought still gone (${JSON.stringify(sold)} -> ${JSON.stringify(back.sold)})`);
    check(JSON.stringify(back.ws) === JSON.stringify(before.ws) && JSON.stringify(back.bench) === JSON.stringify(before.bench) && back.tags === 2, `"continue": the workshops and the parts bench where they were (${JSON.stringify(back.ws)})`);

    // 6. the turned stalls: every collider about a stall lies inside what the stall draws (no wall you cannot see); the back wall and the
    // counters' fronts stop you along their length (no gap); a way through the middle, north to south, round the low counter
    const col = await J(`(() => {
      const LG = G.LevelGen, w = G.world, [RX, RZ] = LG.SHOP_RC, hl = LG.SHOP_L / 2, DEP = LG.SHOP_DEP, E = 0.13, out = [], gaps = [];
      const body = w.colliders.filter((c) => c.alive !== false && c.y1 > 0.45 && c.y0 < 1.7);
      const inside = (x, y, z) => body.some((c) => x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && y >= c.y0 && y <= c.y1);
      for (const [name, , , , , deg, kind] of LG.SHOP_STALLS) {
        const t = deg * Math.PI / 180, ox = RX + Math.sin(t) * LG.SHOP_RB, oz = RZ - Math.cos(t) * LG.SHOP_RB, ry = -t, c = Math.cos(ry), s = Math.sin(ry);
        const loc = (x, z) => { const dx = x - ox, dz = z - oz; return [c * dx - s * dz, s * dx + c * dz]; };   // (world -> the stall's u along, d out)
        const wp = (u, d) => [ox + c * u + s * d, oz - s * u + c * d];
        let worst = 0;
        for (const q of body) {
          const m = loc((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2); if (Math.abs(m[0]) > hl + 0.6 || m[1] < -0.6 || m[1] > DEP + 0.6) continue;
          if (q.x1 - q.x0 > 12 || q.z1 - q.z0 > 12) continue;   // (the room's own floor and walls)
          for (const [x, z] of [[q.x0, q.z0], [q.x1, q.z0], [q.x0, q.z1], [q.x1, q.z1]]) { const [u, d] = loc(x, z); worst = Math.max(worst, Math.abs(u) - hl, -0.04 - d, d - DEP); }
        }
        out.push(name.replace(/^\\S+ /, '') + ' ' + worst.toFixed(3));
        if (worst > E) gaps.push('out ' + name + ' ' + worst.toFixed(2));
        // the back wall along its length; a counter's front along its length
        for (let u = -hl + 0.06; u <= hl - 0.06; u += 0.1) { const p = wp(u, 0.11); if (!inside(p[0], 1.0, p[1])) { gaps.push('back ' + name + ' u ' + u.toFixed(2)); break; } }
        if (!kind) for (let u = -hl + 0.36; u <= hl - 0.36; u += 0.1) { const p = wp(u, 3.0); if (!inside(p[0], 0.6, p[1])) { gaps.push('counter ' + name + ' u ' + u.toFixed(2)); break; } }
      }
      // the way through: a body's width (0.35 each side) free along x = 22 +-2.6 from the gate's side to the door's
      const box = (x, z) => body.some((c) => x + 0.35 > c.x0 && x - 0.35 < c.x1 && z + 0.35 > c.z0 && z - 0.35 < c.z1);
      // (from the door down the carpet between its braziers to the low counter, then past it on either side to the gate)
      const way = [], lane = (x, z0, z1) => { for (let z = z0; z <= z1; z += 0.25) if (box(x, z)) { way.push(x + ',' + z); break; } };
      lane(RX, RZ + 2.3, 39); for (const x of [RX - 2.6, RX + 2.6]) lane(x, 8, RZ + 3);
      return { out, gaps: gaps.slice(0, 8), way };
    })()`);
    console.log('      ' + col.out.join(' | '));
    check(!col.gaps.length, `the turned stalls stop you only where they are drawn, and along all of their back walls and counters ${col.gaps.join(', ')}`);
    check(!col.way.length, `the middle: a way through from the gate to the door on either side of the low counter ${col.way.join(' ')}`);

    // 7. one gate (before a guardian) or three: nothing of the hall stands in a gate's frame, and each gate is reached from the ring
    // (the workshops between the gates' piers: a hall with three has them at x 10 and 34)
    const gt = await J(`(() => { const out = [], nf = [];
      for (const n of [1, 3]) for (const seed of [11, 4242]) {
        const w = G.LevelGen.shop(G.game.area, seed, n), body = w.colliders.filter((c) => c.y1 > 0.45 && c.y0 < 2.2 && !c.gateFrame && c.tag !== 'portcullis' && c.x1 - c.x0 < 12 && c.z1 - c.z0 < 12);
        const frames = w.colliders.filter((c) => c.gateFrame && c.y0 < 2); nf.push(n + ':' + frames.length);
        for (const f of frames) for (const c of body) if (c.x0 < f.x1 - 0.02 && c.x1 > f.x0 + 0.02 && c.z0 < f.z1 - 0.02 && c.z1 > f.z0 + 0.02 && c.y0 < f.y1) out.push(n + ' gates: in a frame at ' + c.x0.toFixed(1) + ',' + c.z0.toFixed(1));
        const box = (x, z) => body.some((c) => x + 0.35 > c.x0 && x - 0.35 < c.x1 && z + 0.35 > c.z0 && z - 0.35 < c.z1);
        for (const ex of w.exits) { for (let z = 0.5; z <= 7; z += 0.25) if (box(ex.x, z)) { out.push(n + ' gates: the way to the gate at x ' + ex.x + ' shut at z ' + z); break; } }
        if (w.exits.length !== n) out.push(n + ' gates: ' + w.exits.length + ' exits');
      }
      return { out: out.slice(0, 8), nf }; })()`);
    check(!gt.out.length && gt.nf.every((x) => +x.split(':')[1] >= 2 * +x.split(':')[0]), `one gate or three: nothing in a gate's frame, every gate reached (the frames' piers ${gt.nf.join(' ')}) ${gt.out.join(', ')}`);

    check(!p.errs.length, 'no errors' + (p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));
  } catch (e) { check(false, 'crashed: ' + (e && e.stack || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nWORKSHOP TEST FAILED (${fails.length})` : '\nWORKSHOP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
