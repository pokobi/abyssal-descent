'use strict';
// A guest drops out in the middle of a run and comes back with the same name; a stranger joins a run under way.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9951;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'J' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    const h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    let g = await ch.page(url('Guest'));
    await g.booted();   // (the page's boot first: a busy machine can take long over it, and the room is joined meanwhile)
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await sleep(3000);
    await g.eval("G.game.run.coins = 777; G.Coop.send({ t: 'sv', d: Object.assign(G.game.playerSnap(), { coins: 777 }) }); 1");
    await sleep(500);
    check(!!(await h.eval("Object.values(G.Coop.saved).some((s) => s.name === 'Guest' && s.d.coins === 777)")), 'the host keeps what the guest carries');
    await h.eval(`for (const e of G.enemies.list) if (e.alive) { G.Coop.lastFoe = e._nid; } 1`);
    await g.close();
    await sleep(9500);
    check(await h.eval('G.Coop.players.size') === 1, 'the guest dropped out');
    g = await ch.page(url('Guest'));
    // (when the way back in times out, what each side was at is told: the rare time-out of joining a room)
    await g.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined', 90000).catch(async (e) => {
      const st = "JSON.stringify(window.G && G.Coop ? { id: G.Coop.id, role: G.Coop.role, live: G.Coop.live, run: !!G.game.run, st: G.game.state, area: G.game.area, tr: !!G.game.transitioning, warm: !!G.game._warming, fp: G.Coop.fpOk, err: (document.getElementById('cl-err') || {}).textContent, players: [...G.Coop.players.values()].map((p) => [p.id, p.name, Math.round(performance.now() - p.seen)]), loading: !!(document.getElementById('loading') && document.getElementById('loading').classList.contains('done')) } : 'no G')";
      console.log('guest', await g.eval(st).catch((x) => x.message)); console.log('host', await h.eval(st).catch((x) => x.message));
      console.log('errs', h.errs.concat(g.errs).slice(0, 4).join(' | ').slice(0, 600));
      throw e;
    });
    await g.eval(off);
    check(await g.eval('G.Coop.fpOk') === true, 'the returning guest builds the same world');
    check(await g.eval('G.game.area') === await h.eval('G.game.area'), 'and stands in the same area');
    check(await g.eval('G.game.run.coins') === 777, 'with the coins they had');
    await sleep(1500);
    // (the same foes, by the host's numbers: the two are read one after the other, and a foe that falls on the host between the readings is
    // still on the guest's screen until word of it arrives - so the lists are read again for a few seconds; one never shown stays missing)
    const ids = "JSON.stringify(G.enemies.list.filter((e) => e.alive && !e.custom).map((e) => e._nid).sort((x, y) => x - y))";
    let a = '', b = '';
    for (let t0 = Date.now(); Date.now() - t0 < 5000; await sleep(250)) { a = await h.eval(ids); b = await g.eval(ids); if (a === b) break; }
    const ha = JSON.parse(a), gb = JSON.parse(b);
    // (the guest's foes the host never told of: what they are and how they came, to see where they were made)
    if (a !== b) console.log('     the guest\'s own foes', await g.eval("JSON.stringify(G.enemies.list.filter((e) => e.alive && !e.custom && !e._nid).map((e) => ({ id: e.def.id, rep: !!e._rep, ally: !!e.ally, st: e.state, by: e.raisedBy ? (e.raisedBy.def || {}).id || 1 : 0, boss: !!e.bossSpawn, grave: !!e.graveSpawn, lv: e.level, at: [Math.round(e.pos.x), Math.round(e.pos.z)], t: Math.round((G.game.time - (e.bornT || 0)) * 10) / 10 })))"));
    check(a === b, `and sees the same foes (${ha.length} / ${gb.length}${a === b ? '' : ': only the host has ' + ha.filter((x) => !gb.includes(x)) + ', only the guest ' + gb.filter((x) => !ha.includes(x)) + ' ' + a + ' / ' + b})`);
    // (foes that come in packs - a ghoul now and then brings another, fieldfoes.js: the guest's copy of one made a second of its own, that
    // the host never had; seen in the hamlet, where they live. Six put down by the host: the guest has the same ones, no more)
    await h.eval("(() => { const d = G.ENEMY_BY_ID.ff_ghoul, P = G.player; window.__gh = []; for (let i = 0; i < 6; i++) { const e = G.game.spawnEnemy({ def: d, at: { x: P.pos.x + 12 + i * 1.5, y: P.pos.y, z: P.pos.z } }); if (e) window.__gh.push(e); } })(); 1");
    for (let t0 = Date.now(); Date.now() - t0 < 5000; await sleep(250)) { a = await h.eval(ids); b = await g.eval(ids); if (a === b) break; }
    check(a === b && (await h.eval('window.__gh.length')) === 6, `foes that come in packs: the guest has the same ones as the host (${a} / ${b})`);
    await h.eval("for (const e of G.enemies.list) if (e.def.id === 'ff_ghoul' && e.alive) { e.alive = false; e.remove(); e.removed = true; } 1"); // (taken away, not killed: no coins to anyone)
    check(await h.eval('G.Coop.players.size') === 2 && await g.eval('G.Coop.players.has(0)'), 'both know each other again');
    // Back into an area cleared while it was there: the area stands cleared on its page as on the host's (its gates open, its objective done),
    // but the clear is not paid again - its coins, bonuses, the max health it gives and the count of areas were in what it carried - nor a
    // boon offered again. (Each time back in, the host's word of the clear paid it all once more: some hundreds of coins a time)
    const enter0 = async (pg) => { await pg.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined', 90000); await pg.eval(off); };
    await h.eval('G.game.clearArea(); 1');
    await g.until('G.game.areaCleared', 15000);
    await sleep(2500); // (the clear's bonuses come in 0.5 / 0.9 s; its boon offer at 1.6 s)
    for (const pg of [h, g]) await pg.eval("G.game.rewardPending = null; if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } 1");
    const paid = "JSON.stringify({ c: G.game.run.coins, a: G.game.run.areasCleared, m: G.player.permMaxHp || 0, r: G.player.revives })";
    await sleep(800);
    const pay0 = await g.eval(paid);
    await g.close();
    await sleep(9500);
    g = await ch.page(url('Guest'));
    await enter0(g);
    await sleep(3000);
    const look = "JSON.stringify({ cl: !!G.game.areaCleared, fp: G.Coop.fingerprint(), fi: G.Coop.fpInfo(), od: !G.game.objective || !!G.game.objective.done })";
    const lh = await h.eval(look), lg = await g.eval(look);
    check(await g.eval(paid) === pay0, `back into the area cleared while it was there: nothing of the clear paid again (${pay0} / ${await g.eval(paid)})`);
    check(lg === lh, `and it stands as on the host's: cleared, its gates open, its objective done (${lh} / ${lg})`);
    check(await g.eval('G.Coop.fpOk') === true, 'its check of the world as it came in holds (the area as built, not with the gates its clear opened)');
    // (its state may be 'paused': a page in a tab behind another stops its game - game.js, visibilitychange - not a screen up)
    check(await g.eval("!G.game.rewardPending && G.game.state !== 'modal'"), `and no boon is offered again (${await g.eval("G.game.state + ' ' + JSON.stringify(G.game.rewardPending || null)")})`);
    // Two of one name: a second "Guest" comes in while the first is still here. Neither is given the other's things - not on coming in,
    // not on coming back (in a new tab: by the name, from the one of it no longer here; reloaded: by its own page's id)
    const coins = (pg) => pg.eval('G.game.run.coins');
    const enter = async (pg) => { await pg.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined', 90000); await pg.eval(off); };
    const keep = (pg, n) => pg.eval(`G.game.run.coins = ${n}; G.Coop.send({ t: 'sv', d: Object.assign(G.game.playerSnap(), { coins: ${n} }) }); 1`);
    let t = await ch.page(url('Guest'));
    await enter(t);
    check(await coins(t) !== 777, `a second Guest coming in is not given the first one's things (${await coins(t)})`);
    await keep(g, 777); await keep(t, 333); await sleep(800);
    check(await h.eval('Object.keys(G.Coop.saved).length') === 2, 'the host keeps the two apart');
    const tErrs = t.errs.slice();
    await t.close();
    await sleep(9500);
    check(await h.eval('G.Coop.players.size') === 2, 'the second Guest dropped out');
    t = await ch.page(url('Guest'));
    await enter(t);
    check(await coins(t) === 333, `the second Guest, back in a new tab, has its own coins (${await coins(t)}), not the first one's`);
    check(await coins(g) === 777, 'and the first keeps theirs');
    await keep(t, 444); await sleep(800);
    const pid0 = await t.eval('G.Coop.pid()');
    await t.eval('G.game.debug = true; location.reload(); 1');
    await sleep(3000);
    await enter(t);
    check(await t.eval('G.Coop.pid()') === pid0, 'the page keeps its id over a reload');
    check(await coins(t) === 444, `reloaded, it is known by its page's id and has its own coins again (${await coins(t)})`);
    check(await h.eval('G.Coop.players.size') === 3, 'all three are in');
    // a boon paid for and not picked: the host keeps the price as paid and the boon as owed (game.js paidDue), and all that comes in while its
    // screen is up (the others fight on). Cut off there, one comes back to the same cards
    const kept = async () => JSON.parse(await h.eval(`JSON.stringify((({ d }) => ({ coins: d.coins, bd: d.bd || null, chp: (d.run.chp || []).length }))(G.Coop.saved['p:${pid0}']))`));
    // (the page stands paused till its player clicks to go on, and what is owed waits for that: goes on by itself here)
    const GOON = "setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } }, 100); 1";
    // (coins are thrown out at the chest and fly in, up to 6 s of the game's own clock: till none is under way)
    const landed = async () => { await sleep(2500); await t.until("!G.combat.pickups.some((p) => p.kind === 'coin')", 25000); await sleep(400); };
    const again = async () => { tErrs.push(...t.errs); await t.eval('G.game.debug = true; location.reload(); 1'); await sleep(3000); await enter(t); await t.eval(GOON); };
    const cards = async () => JSON.parse(await t.eval("JSON.stringify([...document.querySelectorAll(':is(.bs-cards .card, [data-sig=pick-boon] .nu-card)')].map((c) => c.textContent.slice(0, 60)))"));
    const boons = () => t.eval('[...G.player.buffs.values()].reduce((a, b) => a + b, 0)');
    const BUFF = "G.game.state === 'buff' && document.querySelectorAll(':is(.bs-cards .card, [data-sig=pick-boon] .nu-card)').length > 0";
    await sleep(600);
    let k = await kept(); check(k.coins === 444 && !k.bd, `before the price: ${JSON.stringify(k)}`);
    await t.eval("G.game.run.coins -= 300; G.game.boonSoon(); setTimeout(() => G.game.offerPaid('boost'), 60); 1");
    await t.until(BUFF, 8000); await sleep(900);
    k = await kept(); check(k.coins === 144 && k.bd && k.bd.k === 'boost', `paid for, its cards up: ${JSON.stringify(k)}`);
    const c0 = await cards(), nb = await boons();
    await t.eval("G.game.run.coins += 50; G.Inv.give(G.player, 'valuable', G.VALUABLES[0].id, 1); 1"); await sleep(700);
    k = await kept(); check(k.coins === 194, `what comes in while they are up is kept too: ${JSON.stringify(k)}`);
    await again(); await t.until(BUFF, 30000);
    const c1 = await cards();
    check(await coins(t) === 194 && c0.length > 0 && JSON.stringify(c0) === JSON.stringify(c1), `cut off there and back: ${await coins(t)} coins and the same cards (${JSON.stringify(c0.map((q) => q.slice(0, 12)))} / ${JSON.stringify(c1.map((q) => q.slice(0, 12)))})`);
    check(await t.eval("[...G.Inv.pcs(G.player), G.player.bag].some((c) => c.items.some((i) => i.type === 'valuable' && i.id === G.VALUABLES[0].id))"), 'and the thing that came in');
    await t.eval('G.ui._buffApi.pick(0); 1');
    await t.until(`[...G.player.buffs.values()].reduce((a, b) => a + b, 0) === ${nb + 1}`, 5000);
    await sleep(900);
    k = await kept(); check(k.coins === 194 && !k.bd, `picked: ${JSON.stringify(k)}`);
    await again(); await sleep(3500);
    check(await boons() === nb + 1 && await t.eval("G.game.state !== 'buff'"), `back again: the boon is theirs, once (${await boons()} of ${nb + 1})`);

    // a chest opened, the line lost before its answer came: its coins are given to the one who comes back, once
    const free = JSON.parse(await h.eval("JSON.stringify(G.world.interactables.map((x, i) => x.type === 'chest' && !x.trap && !x.locked && !x.opened && x.owner === undefined ? i : -1).filter((i) => i >= 0))"));
    check(free.length >= 2, `chests to open: ${free.length}`);
    const openIt = (i) => t.eval(`(() => { const it = G.world.interactables[${i}]; it.opened = true; it.openAnim = 0; it.pay = G.game.chestPay(it.tier, G.game.area, it.pos); G.game.fillChest(it); G.game.spillChest(it); return 1; })()`);
    let n0 = await coins(t);
    await t.eval('G.Coop.handlers.cgive = () => {}; 1'); await openIt(free[0]); await sleep(900);
    check(await coins(t) === n0 && await h.eval(`!!G.world.interactables[${free[0]}].taken`), 'the host has it as opened, its answer lost on the way');
    await again(); await landed();
    const n1 = await coins(t); check(n1 > n0, `back: its coins come (${n0} -> ${n1}; paid for by number: ${await t.eval('(G.game.run.chp || []).length')})`);
    await again(); await landed();
    check(await coins(t) === n1, `and not a second time (${await coins(t)})`);
    // (one whose answer came: paid there and then, nothing more to come. Cut off with its coins still in the air: they are kept)
    n0 = n1; await openIt(free[1]); await t.until('G.combat.pickups.some((p) => p.kind === "coin")', 5000); await sleep(60);
    await again(); await landed();
    const n2 = await coins(t); check(n2 > n0, `cut off with the coins still in the air: ${n0} -> ${n2}`);
    await again(); await landed();
    check(await coins(t) === n2, `and no more of them after (${await coins(t)})`);

    // a brew's results up, 不屈 just used, the shield and the mercenary hurt: cut off there, each is as it was left - the same three results,
    // the two materials gone; one taken, and nothing of it a second time (areas.js GM.run.alch, classes.js CL.keep, rooms2.js mercKeep)
    const tj = async (js) => JSON.parse(await t.eval(`(async () => JSON.stringify(await (async () => { const GM = G.game, P = G.player, R2 = G.Rooms2, wait = (ms) => new Promise((r) => setTimeout(r, ms)); ${js} })() ?? null))()`));
    const aN = await h.eval('G.game.area') + 1;
    for (const pg of [h, t]) await pg.eval("G.game.rewardPending = null; G.game._boonUp = null; G.ui.clearScreen(); if (G.game.state !== 'playing') G.game.state = 'playing'; 1");
    await h.eval(`G.game.transitioning = false; G.Coop.go(${aN}, 'alchemy'); 1`);
    await t.until(`G.game.area === ${aN} && G.game.stage === 'alchemy' && G.Coop.fpOk !== undefined`, 90000); for (const pg of [h, t]) await pg.running(); await sleep(1500);
    const ARM = "G.Inv.pcs(P).flatMap((c) => c.items).concat(Object.values(P.equip)).filter((o) => o && o.type === 'armor').map((o) => o.id).sort()", CARDS = "[...document.querySelectorAll('#screens :is(.card .c-name, .nu-card .nu-name)')].map((c) => c.textContent)";
    const st0 = await tj(`G.ui.clearScreen(); GM.state = 'playing'; P.cls = 'heavy'; GM.run.cls = 'heavy'; P.perks = ['heavy_2a', 'heavy_2b']; P._cs = null; P.recalc(); P.hp = P.stats.maxHp;
      for (const c of G.Inv.pcs(P)) c.items.length = 0; for (const k in P.equip) P.equip[k] = null; for (const d of G.ARMOR.filter((x) => x.rarity === 'epic').slice(0, 2)) G.Inv.give(P, 'armor', d.id, 1);
      GM.run.merc = { type: Object.keys(R2.MERCS)[0], lv: R2.mercLv0(), xp: 0, v: 1, left: 8, downs: 0, dArea: 0 }; R2.spawnMerc(); await wait(300);
      G.Areas.useAlchemy(); await wait(300); for (let k = 0; k < 2; k++) { const b = [...document.querySelectorAll('.ns-tile')].find((x) => !x.classList.contains('on') && !x.classList.contains('off') && /^(eq|bag):/.test(x.dataset.i)); if (b) b.click(); await wait(150); }
      document.getElementById('alch-go').click(); await wait(300); const CL = G.Classes, s = CL.state(); s.gritT = GM.time + 80; s.shHp = CL.shMax() * 0.3; s.shUpT = GM.time; const m = R2.mercAlly; m.hp = R2.mercStats(GM.run.merc).full * 0.3; m.lastHurt = GM.time;
      await wait(900); return { cards: ${CARDS}, arm: ${ARM}, grit: Math.round(CL.gritLeft()) };`);
    check(st0.cards.length === 3 && !st0.arm.length, `the guest brews two: three results up, the two gone (${JSON.stringify(st0)})`);
    await again();
    const st1 = await tj(`for (let i = 0; i < 90 && !document.querySelector('#screens :is(.card, .nu-card)'); i++) await wait(100); const CL = G.Classes, s = CL.state(), m = R2.mercAlly; return { cards: ${CARDS}, arm: ${ARM}, grit: Math.round(CL.gritLeft()), sh: +((s.shHp ?? CL.shMax()) / CL.shMax()).toFixed(2), merc: m ? +(m.hp / R2.mercStats(GM.run.merc).full).toFixed(2) : -1 };`);
    check(JSON.stringify(st1.cards) === JSON.stringify(st0.cards) && !st1.arm.length, `cut off there and back: the same three, the two still gone (${JSON.stringify(st1)})`);
    check(st1.grit > 30 && st1.grit <= 80, `不屈's wait goes on: ${st0.grit} -> ${st1.grit} s`);
    check(st1.sh >= 0.29 && st1.sh < 0.999 && st1.merc >= 0.29 && st1.merc < 0.95, `the shield and the mercenary as they were left, mending from there: ${st1.sh}, ${st1.merc}`);
    const st2 = await tj(`{ const c = document.querySelector('#screens :is(.card, .nu-card)'); c.click(); if (c.classList.contains('nu-card')) c.click(); } await wait(1300); return { arm: ${ARM}, owed: GM.run.alch || null };`);
    check(st2.arm.length === 1 && !st2.owed, `one taken: that one (${JSON.stringify(st2)})`);
    await again(); await sleep(4000);
    const st3 = await tj(`return { arm: ${ARM}, owed: GM.run.alch || null, cards: ${CARDS} };`);
    check(JSON.stringify(st3.arm) === JSON.stringify(st2.arm) && !st3.owed && !st3.cards.length, `back once more: not a second time (${JSON.stringify(st3)})`);
    await sleep(1000);
    check(!h.errs.length && !g.errs.length && !tErrs.length && !t.errs.length, 'no errors ' + h.errs.concat(g.errs, tErrs, t.errs).slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nREJOIN TEST FAILED (${fails.length})` : '\nREJOIN TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
