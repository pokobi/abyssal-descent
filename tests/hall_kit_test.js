'use strict';
// The hall's kit goes down as it was seen (js/hallkit.js): the armour's enchantments in the hall are those the run starts with; the same
// pieces through a re-entry, a class changed and back, a page reloaded; dealt anew back from a run; at the merit table only the row bought
// anew is dealt again (the armour as a set); what was used up or worn in the hall is full on the way down; nothing thrown away there comes
// back twice; a run taken up again (続きから) has its own things; another page of the same save changing the record is followed.
// Lines: "ok   [n] what | values", "FAIL [n] what | values", "info [n] what | values".
// Run alone, muted, on its own port: COOP_PORT=9880 node tests/hall_kit_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9880;
const SETUP = `G.save.data.settings.volume = 0; G.save.data.settings.lobbyAsked = true; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true;
  window.play = () => { G.ui.clearScreen(); G.game.state = 'playing'; return 1; };
  window.hall = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.toTitle(); G.Lobby.enter({ noAsk: true, quiet: true }); play(); return 1; };
  // the armour as worn (and in the bag): slot -> id, its enchantments, the test's own mark (rr), its wear
  window.arm = () => { const P = G.player, o = {}; for (const k in P.equip) { const it = P.equip[k]; o[k] = it ? { id: it.id, e: JSON.stringify(it.ench || []), rr: it.rr || 0, dur: it.dur, br: !!it.broken } : null; }
    for (const it of P.bag.items) if (it.type === 'armor') o['bag:' + it.id] = { id: it.id, e: JSON.stringify(it.ench || []), rr: it.rr || 0, dur: it.dur, br: !!it.broken }; return o; };
  window.ench = () => { const a = arm(); return Object.keys(a).sort().map((k) => k + '=' + (a[k] ? a[k].id + a[k].e + '#' + a[k].rr : '')).join('|'); };
  window.mark = (n) => { const P = G.player; let i = 0; for (const k in P.equip) if (P.equip[k]) P.equip[k].rr = n + i++; G.HallKit.keep(); return ench(); };
  window.cnt = () => { const P = G.player; const a = G.Inv.counts(P, false), b = G.Inv.counts(P, true); for (const k in b) a[k] = (a[k] || 0) + b[k]; return a; };
  window.lay = () => { const P = G.player, IV = G.Inv; return IV.pcs(P).map((c) => c.items.map((i) => i.type + ':' + i.id + '@' + i.x + ',' + i.y + (i.rot ? 'r' : '')).sort().join('+')).join(';'); };
  window.guns = () => G.player.weapons.map((w) => w.id + '/' + w.mag + '/' + JSON.stringify(w.atts)).join() + ' bag:' + G.player.bag.items.filter((i) => i.type === 'gun').map((i) => i.id + '/' + JSON.stringify(i.gun || {})).join();
  1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const out = (tag, n, what, v) => console.log(`${tag} [${n}] ${what}${v === undefined ? '' : ' | ' + (typeof v === 'string' ? v : JSON.stringify(v))}`);
  const check = (ok, n, what, v) => { out(ok ? 'ok  ' : 'FAIL', n, what, v); if (!ok) fails.push(n + ' ' + what); };
  const info = (n, what, v) => out('info', n, what, v);
  try {
    let p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
    const boot = async () => { await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted(); await p.eval(SETUP); };
    await boot();
    // a soldier with a set of uncommon armour (two steps), points enough for the rest; nothing kept from before
    await p.eval(`localStorage.removeItem(G.HallKit.KEY); G.Classes.remember('soldier'); delete G.save.data.lobbyOrder;
      const d = G.save.data; d.meta = d.meta || {}; d.meta.got = (d.meta.got || 0) + 9000; d.meta.rev = (d.meta.rev || 0) + 1; G.save.write();
      G.Meta.refundAll(null); G.Meta.buy({ cls: 'soldier', grade: 'a' }); G.Meta.buy({ cls: 'soldier', grade: 'a' }); 1`);
    await p.eval("document.getElementById('t-enter').click(); 1"); await sleep(500); await p.eval('play()'); await p.frames(4);
    const down = async () => {
      await p.eval('for (let i = 1; i <= 3; i++) G.game.clearRun(i); 1');
      await p.eval('G.Lobby.descend(); 1');
      await p.until("G.game.stage !== 'lobby' && !!G.world && !G.world.lobby && !!G.game.run && !G.game.run.lobby", 40000);
      await p.running(null, 90000); await p.eval('play()'); await p.frames(3);
    };
    // (HK_SHOTS=folder: the bag with the chest piece's card, in the hall and right after going down - for the eye)
    const shot = async (name) => {
      if (!process.env.HK_SHOTS) return;
      require('fs').mkdirSync(process.env.HK_SHOTS, { recursive: true });
      await p.eval('G.InvUI.open(null); 1'); await p.frames(4); await sleep(500);
      const at = JSON.parse(await p.eval(`JSON.stringify((() => { const e = document.querySelector('#inv-ui [data-eq="chest"]') || document.querySelector('#inv-ui .iv-eq'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })())`));
      if (at) { await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0] - 60, y: at[1] }); await sleep(80); await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] }); await sleep(600); }
      await p.shot(path.join(process.env.HK_SHOTS, name + '.png'));
      info('shot', name, await p.eval('JSON.stringify(G.player.equip.chest && G.player.equip.chest.ench)'));
      await p.eval('G.InvUI.close(); play()');
    };
    const toHall = async () => { await p.eval('G.game.toLobby(); 1'); await sleep(500); await p.eval('play()'); await p.frames(4); };

    // ---- 1: the hall's armour is the run's ----
    const a0 = await J('return { e: mark(100), worn: Object.values(G.player.equip).filter(Boolean).length, kit: G.Meta.kitOf("soldier").armor };');
    check(a0.worn === 5 && a0.kit.length === 5, '1.0', 'the soldier stands in the hall in its five pieces of uncommon armour', a0);
    await p.eval('hall()'); await p.frames(3);
    const a1 = await J('return ench();');
    check(a1 === a0.e, '1.1', 'out to the title and in again: the same pieces (enchantments and the mark)', { before: a0.e, after: a1 });
    await p.eval("G.Lobby.setClass('mage'); 1"); await p.frames(2);
    const mageE = await J('return ench();');
    await p.eval("G.Lobby.setClass('soldier'); 1"); await p.frames(2);
    const a2 = await J('return ench();');
    check(a2 === a0.e, '1.2', 'the class changed to the mage and back: the soldier\'s pieces as they were', { before: a0.e, after: a2, mage: mageE });
    await p.eval('G.HallKit.keep(); G.game.debug = true; setTimeout(() => location.reload(), 50); 1');
    await sleep(1500); await boot();
    await p.eval("document.getElementById('t-enter').click(); 1"); await sleep(500); await p.eval('play()'); await p.frames(4);
    const a3 = await J('return ench();');
    check(a3 === a0.e, '1.3', 'the page reloaded and the hall entered again: the same pieces', { before: a0.e, after: a3 });

    // ---- 2: used up and worn in the hall, a gun put away: down with the layout, full ----
    const used = await J(`const P = G.player, o = {};
      o.c0 = cnt(); const b = P.bag.items.concat(...Object.values(P.spec).map((c) => c.items)).find((i) => i.type === 'item' && i.n > 1); if (b) b.n -= 1;
      for (const k in P.equip) if (P.equip[k]) { P.equip[k].dur = 1; }
      G.weapons.shoot(P.weapon, G.weapons.stats(P.weapon)); o.mag = P.weapon.mag;
      G.game.stowGun(P.weapon); o.c1 = cnt(); o.lay = lay(); o.guns = guns(); G.HallKit.keep(); return o;`);
    info('2.0', 'in the hall: one of a stack taken off, the armour worn down to 1, a shot fired, the gun put into the bag', used);
    const hallE = await J('return ench();');
    await shot('1_hall');
    await down();
    await shot('2_run');
    const r1 = await J(`const P = G.player; return { e: ench(), arm: arm(), c: cnt(), lay: lay(), guns: guns(), hp: P.hp, max: P.stats.maxHp, rec: (G.HallKit.read().soldier || {}).gone || 0 };`);
    check(r1.e === hallE, '2.1', 'down: the run\'s armour is the hall\'s (each piece\'s enchantments, the mark)', { hall: hallE, run: r1.e });
    check(Object.values(r1.arm).every((x) => !x || (x.dur === undefined && !x.br)), '2.2', 'worn down in the hall: whole in the run', r1.arm);
    check(JSON.stringify(r1.c) === JSON.stringify(used.c0), '2.3', 'the counts the kit gives (a stack made up again)', { hall0: used.c0, run: r1.c });
    check(/ bag:\S+/.test(r1.guns) && !/"mag"/.test(r1.guns), '2.4', 'the gun put into the bag in the hall is in the bag in the run, its rounds full', r1.guns);
    check(r1.hp >= r1.max && r1.rec === 1, '2.5', 'full health; the soldier\'s record spent', { hp: r1.hp, max: r1.max, rec: r1.rec });

    // ---- 3: back from the run, dealt anew ----
    await toHall();
    const b1 = await J('return { e: ench(), guns: guns() };');
    check(b1.e !== hallE && !/#10\d/.test(b1.e), '3.1', 'back in the hall from the run: the soldier\'s armour dealt anew (not the marked pieces)', { was: hallE, now: b1.e });
    check(!/ bag:\S/.test(b1.guns), '3.2', 'and the kit as dealt (the gun in hand)', b1.guns);
    await p.eval("G.Lobby.setClass('mage'); 1"); await p.frames(2);
    const mageE2 = await J('return ench();');
    check(mageE2 === mageE, '3.3', 'the mage, not taken down, keeps its own (only the class of the run is dealt anew)', { before: mageE, after: mageE2 });
    await p.eval("G.Lobby.setClass('soldier'); 1"); await p.frames(2);

    // ---- 4: the merit table: a gun bought keeps the armour; a step of armour deals all five anew ----
    const m0 = await J('return mark(200);');
    await p.eval("G.Meta.buy({ cls: 'soldier', grade: 'g' }); G.Lobby.closeUI(); play()"); await p.frames(3);
    const m1 = await J('return { e: ench(), gun: G.player.weapon && G.player.weapon.id, kit: G.Meta.kitOf("soldier").gun };');
    check(m1.e === m0 && m1.gun === m1.kit, '4.1', 'the gun\'s grade bought: the new gun in hand, the armour as it was', { before: m0, after: m1 });
    await p.eval("G.Meta.refund({ cls: 'soldier', grade: 'a' }); G.Lobby.closeUI(); play()"); await p.frames(3);
    await p.eval("G.Meta.buy({ cls: 'soldier', grade: 'a' }); G.Lobby.closeUI(); play()"); await p.frames(3);
    const m2 = await J('return { e: ench(), arm: arm() };');
    const same = Object.keys(m2.arm).filter((k) => m2.arm[k] && m2.arm[k].rr >= 200);
    check(!same.length && Object.values(m2.arm).filter(Boolean).length === 5, '4.2', 'the armour stepped down and up again: all five pieces dealt anew', { before: m0, after: m2.e });
    // a sight bought and chosen at the table: on the gun in hand, the armour (its enchantments) as it was; chosen off again, the same
    const s0 = await J("return mark(300);");
    await p.eval("G.Meta.buy({ cls: 'soldier', kind: 'optic:o_holo' }); G.Lobby.closeUI(); play()"); await p.frames(3);
    const q1 = await J('return { e: ench(), opt: G.player.weapon && G.attBase(G.player.weapon.atts.optic), sig: G.HallKit.read().soldier.sig.g };');
    check(q1.e === s0 && q1.opt === 'o_holo' && /o_holo/.test(q1.sig), '4.3', 'a sight chosen at the table: on the gun in hand (the gun\'s row dealt again), the armour\'s enchantments as they were', { before: s0, after: q1 });
    await p.eval("G.Meta.choose('soldier', 'optic', null); G.Lobby.closeUI(); play()"); await p.frames(3);
    const q2 = await J('return { e: ench(), opt: (G.player.weapon && G.player.weapon.atts.optic) || null };');
    check(q2.e === s0 && q2.opt === null, '4.4', 'the class\'s own (none) chosen again: the sight off, the armour as it was', q2);
    await p.eval("G.Meta.choose('soldier', 'optic', 'optic:o_holo'); G.Lobby.closeUI(); play()"); await p.frames(3);

    // ---- 5: nothing gained by things left on the hall's floor ----
    const f0 = await J(`const P = G.player, IV = G.Inv; const o = { c0: cnt() }; const it = P.bag.items.concat(...Object.values(P.spec).map((c) => c.items)).find((i) => i.type === 'item');
      if (it) { for (const c of IV.pcs(P)) if (c.items.includes(it)) IV.remove(c, it); IV.dropToGround(it, P.pos.clone()); }
      o.c1 = cnt(); o.ground = IV.ground.length; G.HallKit.keep(); return o;`);
    await down();
    const f1 = await J('return { c: cnt(), ground: G.Inv.ground.length, opt: G.player.weapons.map((w) => w.atts.optic || null).join(), e: ench() };');
    check(JSON.stringify(f1.c) === JSON.stringify(f0.c0) && f1.ground === 0, '5.1', 'a stack put on the hall\'s floor (by hand: the bag offers no way there): the run has the kit\'s counts, nothing more, nothing on its floor', { hall: f0, run: f1 });
    check(/o_holo/.test(f1.opt) && f1.e === s0, '5.0', 'down: the sight chosen at the table is on the run\'s gun, the armour the hall\'s', { opt: f1.opt, e: f1.e, hall: s0 });
    // and the menus of the bag in the hall offer no 捨てる (tests/lobby_inv_audit_test.js 10.1 tries every way): the rule it reads
    await toHall();
    const nd = await J("return { lobby: G.Lobby.active };");
    check(nd.lobby, '5.2', 'in the hall (invui.js noDrop is G.Lobby.active)', nd);

    // ---- 6: 続きから has the run's own things ----
    const c0 = await J('return mark(300);');
    await down();
    await p.eval("G.Inv.give(G.player, 'item', 'u_plate', 3); G.game.saveRun(G.game.area, G.game.stage); 1");
    const cr = await J('return { c: cnt(), e: ench() };');
    await toHall();
    const ch2 = await J('return ench();');
    await p.eval("G.Lobby.open('stele'); 1"); await sleep(300);
    await p.eval("document.querySelector('#screens [data-go=\"1\"]').click(); 1");
    await p.until("!G.Lobby.active && !!G.game.run && !G.game.run.lobby && !G.world.lobby", 40000);
    await p.running(null, 90000); await p.eval('play()'); await p.frames(3);
    const cont = await J('return { c: cnt(), e: ench() };');
    check(JSON.stringify(cont.c) === JSON.stringify(cr.c) && cont.e === cr.e && cr.e === c0, '6.1', '続きから: the run\'s things (its three アーマープレート more, its armour), not the hall\'s', { run: cr, hall: ch2, cont });
    await toHall();
    const ch3 = await J('return ench();');
    check(ch3 !== ch2, '6.2', 'back from the run taken up again: dealt anew once more', { before: ch2, after: ch3 });

    // ---- 7: another page of the same save (the record written there, a storage event here) ----
    const o0 = await J(`const K = G.HallKit.KEY, all = JSON.parse(localStorage.getItem(K)), r = all.soldier;
      for (const k in r.snap.inv.equip) if (r.snap.inv.equip[k]) r.snap.inv.equip[k].rr = 777;
      r.rev += 1; localStorage.setItem(K, JSON.stringify(all)); window.dispatchEvent(new StorageEvent('storage', { key: K })); return ench();`);
    await p.frames(3);
    const o1 = await J('return ench();');
    check(/#777/.test(o1), '7.1', 'the record changed by another page: the kit in hand here follows it', { before: o0, after: o1 });
    const o2 = await J(`const K = G.HallKit.KEY, all = JSON.parse(localStorage.getItem(K)); all.soldier = { rev: all.soldier.rev + 1, gone: 1 }; localStorage.setItem(K, JSON.stringify(all)); window.dispatchEvent(new StorageEvent('storage', { key: K })); return 1;`);
    await p.frames(3);
    const o3 = await J('return { e: ench(), rec: !!(G.HallKit.read().soldier || {}).snap };');
    check(!/#777/.test(o3.e) && o3.rec, '7.2', 'spent by the other page (it went down): dealt anew here, and kept again', o3);
    // an old save (none kept) and a broken record: nothing falls over
    await p.eval(`localStorage.setItem(G.HallKit.KEY, '{"soldier":{"rev":5,"sig":{},"snap":{"weapons":"x","inv":{"bag":[{"t":"armor","id":"nope"}]}}}}'); hall()`); await p.frames(3);
    const bad = await J('return { e: ench(), guns: G.player.weapons.length };');
    check(bad.guns === 1, '7.3', 'a broken record: the kit as dealt', bad);

    const errs = p.errs.filter((e) => !/WebGL|CONTEXT_LOST|context lost|favicon/i.test(e));
    check(!errs.length, '9.9', 'no errors on the page', errs.slice(0, 4).join(' | ').slice(0, 800));
    await p.eval('G.Meta.refundAll(null); 1');
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nHALL KIT: ${fails.length} FAIL\n - ${fails.join('\n - ')}` : '\nHALL KIT: no FAIL');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
