'use strict';
// The buyer's table (js/pawn.js) in a shared run: what lies on it, not sold, is never lost and never there twice - one goes down with the
// table up, another comes into the run meanwhile, the host takes everyone through a gate, the line is cut (the page reloaded, the page closed
// and opened again), the host's answer brings another box up over it. Each time everything the player has is counted before and after.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9962;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10&pc=1', room = 'W' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    const HELP = `G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0);
      G.Inv.onLoot = () => {}; // (what a foe that falls carried flies into the bag by itself: haul.js. None of it here, where all one has is counted)
      window.OWN = () => { const P = G.player, IV = G.Inv, n = {}, add = (k, c) => { n[k] = (n[k] || 0) + c; }, one = (o) => { add(o.type + ':' + o.id, o.n || 1); for (const a of Object.values((o.gun && o.gun.atts) || {})) if (a) add('att:' + a, 1); }, arm = (k, w) => { add(k + ':' + w.id, 1); for (const a of Object.values(w.atts || {})) if (a) add('att:' + a, 1); };
        for (const c of IV.pcs(P)) c.items.forEach(one); (P.over || []).forEach(one); G.Pawn.laid().forEach(one); Object.values(P.equip).forEach((o) => o && one(o)); P.weapons.forEach((w) => arm('gun', w)); if (P.melee && P.melee.id !== (G.BARE_MELEE || 'fists')) arm('melee', P.melee); return JSON.stringify(Object.entries(n).sort()); };
      window.PLAY = () => { G.game.rewardPending = null; if (G.game.state !== 'playing' && !G.InvUI.isOpen()) { G.ui.clearScreen(); G.game.state = 'playing'; } for (const e of G.enemies.list) if (e.alive) { e.alive = false; e.remove && e.remove(); e.removed = true; } G.player.invulnT = 0; G.game.dev = { god: true, speed: 1 }; return 1; };
      // (one who is down cannot open the screen at all, and what a test then lays by hand has nothing to shut: the foes of the area must not get
      // the guest meanwhile, but in the part where it is to go down). A little of everything into the bag; then all of it on the table
      window.GIVE = () => { const P = G.player, IV = G.Inv; for (const id of ['v_ring', 'v_chalice', 'v_scepter']) IV.put(P.bag, IV.make('valuable', id, 1)); IV.put(P.bag, IV.make('att', G.ATTACHMENTS.find((a) => a.slot === 'mag').id, 1)); for (const s of G.ARMOR_SLOTS.slice(0, 2)) if (!P.equip[s.id]) IV.equip(P, IV.make('armor', G.ARMOR.find((x) => x.slot === s.id).id, 1), null); IV.changed(P.bag); return 1; };
      window.LAY = () => { const P = G.player, IV = G.Inv, PW = G.Pawn; PLAY(); PW.open(); for (const c of IV.pcs(P)) for (const it of c.items.slice()) PW.lay({ it, from: c }); for (const w of G.weapons.gunSlots()) if (w) PW.lay({ w }); PW.lay({ melee: true }); for (const s of Object.keys(P.equip)) if (P.equip[s]) PW.lay({ eq: s }); IV.changed(P.bag); return G.InvUI.isOpen() ? PW.laid().length : 'screen not up' + (P.dead ? ', down' : ''); };
      1`;
    const ready = async (pg) => { await pg.until('window.G && G.Coop && G.game.run && G.Coop.fpOk !== undefined && !G.game._warming && !G.game.transitioning', 90000); await pg.eval(HELP); await pg.eval('G.game.dev = { god: true, speed: 1 }; 1'); }; // (come back into an area with its foes about: they must not get the guest before the next step)
    const h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted(); await sleep(300);
    let g = await ch.page(url('Guest'));
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    await h.eval(HELP); await g.eval(HELP);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await h.eval('G.game.dev = { god: true, speed: 1 }; 1');
    await sleep(1200);
    for (const pg of [h, g]) await pg.eval('PLAY(); GIVE()');
    await sleep(800);
    const own = (pg) => pg.eval('OWN()'), laid = (pg) => pg.eval('G.Pawn.laid().length');
    const same = (a, b) => (a === b ? '' : '\n  ' + a + '\n  ' + b);

    // 1. the guest goes down with everything on the table
    const g0 = await own(g), n1 = await g.eval('LAY()');
    await g.eval("G.player.revives = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.game.dev = null; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1");
    await sleep(1200);
    const dn = await g.eval('G.player.dead'), g1 = await own(g);
    check(n1 > 4 && dn && !(await laid(g)) && !(await g.eval('G.InvUI.isOpen()')) && g1 === g0, `down with ${n1} things on the table: the screen shut, each thing with its owner once${same(g0, g1)}`);

    // 2. down, the line cut and back (the page reloaded): the same things
    await g.eval('G.game.debug = true; location.reload(); 1'); await sleep(3000); await ready(g); await sleep(1500);
    const g2 = await own(g);
    check(await g.eval('G.player.dead') && g2 === g0, `reloaded while down: the same things${same(g0, g2)}`);

    // 3. the host takes them through a gate, its own table and the guest's full
    const go = async (n) => { await h.eval(`PLAY(); G.Coop.go(${n}, 'combat'); 1`); for (const pg of [g, h]) { await pg.until(`G.game.area === ${n} && !G.game._warming && !G.game.transitioning`, 30000); } await sleep(900); };
    await go(2); await h.eval('PLAY()'); await g.eval('PLAY()');
    const h0 = await own(h), g3 = await own(g), hn = await h.eval('LAY()'), gn = await g.eval('LAY()');
    await sleep(1500);
    await h.eval("G.Coop.go(3, 'combat'); 1"); for (const pg of [g, h]) await pg.until('G.game.area === 3 && !G.game._warming && !G.game.transitioning', 30000); await sleep(900);
    const h1 = await own(h), g4 = await own(g);
    check(hn > 4 && gn > 4 && !(await laid(h)) && !(await laid(g)) && h1 === h0 && g4 === g3, `through a gate with both tables full (${hn}, ${gn}): each has its own${same(h0, h1)}${same(g3, g4)}`);

    // 4. the line cut with the table full: the page reloaded, then closed and opened again. What the host kept of the guest holds the table's things
    await g.eval('PLAY(); 1'); const gA = await own(g), gc = await g.eval('G.game.run.coins'), ln = await g.eval('LAY()'); await sleep(2500);
    const kept = await h.eval("(() => { const s = Object.values(G.Coop.saved).find((x) => x.name === 'Guest'); return s ? s.d.invGrid.bag.length : -1; })()");
    await g.eval('G.game.debug = true; location.reload(); 1'); await sleep(3000); await ready(g); await sleep(1500);
    const gB = await own(g);
    check(ln > 4 && kept >= ln && !(await laid(g)) && gB === gA && await g.eval('G.game.run.coins') === gc, `cut off with ${ln} things on the table (the host kept ${kept}) and reloaded: each thing once, nothing paid${same(gA, gB)}`);
    await g.eval('PLAY(); 1'); const ln2 = await g.eval('LAY()'); await sleep(2500);
    await h.eval('PLAY()'); await g.close(); await sleep(9500);
    check(await h.eval('G.Coop.players.size') === 1, 'the guest dropped out');
    g = await ch.page(url('Guest')); await ready(g); await sleep(1500);
    const gC = await own(g);
    check(ln2 > 4 && gC === gA, `closed with ${ln2} on the table, opened again: each thing once${same(gA, gC)}`);

    if (await g.eval('G.player.dead')) console.log('     the guest is down as it comes back: ' + await g.eval("JSON.stringify([G.player.hp, G.player.revives, G.RunLog.hits.slice(-4), G.game.lastCause])"));
    // 5. a third comes into the run while the host and the guest have their tables full: nothing on either moves; shut, all is back
    for (const pg of [h, g]) await pg.eval('PLAY()');
    const h2 = await own(h), hl = await h.eval('LAY()'), gl = await g.eval('LAY()');
    const t = await ch.page(url('Third')); await ready(t); await sleep(2000);
    const tl = [await laid(h), await laid(g), await laid(t)], hm = await own(h), gm = await own(g), t0 = await own(t);
    await h.eval('G.InvUI.close(); 1'); await g.eval('G.InvUI.close(); 1'); await sleep(300);
    const h3 = await own(h), gD = await own(g);
    const who = await h.eval("JSON.stringify([...G.Coop.players.values()].map((p) => [p.id, p.name, !!p.dead]))"), left = [await laid(h), await laid(g)];
    check(JSON.parse(who).length === 3, `a third is in the run with the host and the guest (${who})`);
    check(hl > 4 && gl > 4 && !tl[2] && hm === h2 && gm === gA, `their tables full as it comes in (${JSON.stringify([hl, gl, tl])}): both have what they had${same(h2, hm)}${same(gA, gm)}`);
    check(h3 === h2 && gD === gA && !left[0] && !left[1], `the tables shut: each thing back once (${JSON.stringify(left)})${same(h2, h3)}${same(gA, gD)}`);
    check(t0 !== h2 && t0 !== gA, 'and the one who came in has a kit of its own, not theirs');
    const bad = [h, g, t].flatMap((x) => x.errs);
    check(!bad.length, 'no errors ' + bad.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { check(false, 'crashed: ' + (e && e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nPAWN COOP TEST FAILED (${fails.length})` : '\nPAWN COOP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
