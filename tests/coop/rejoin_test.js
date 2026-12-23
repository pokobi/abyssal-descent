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
    // a boon paid for: till it is picked the host keeps what was carried before the price, then the price and the boon together
    const kept = () => h.eval(`(() => { const s = G.Coop.saved, l = Object.values(s).filter((x) => x.d.coins === 444 || x.d.coins === 144); return l.length === 1 ? l[0].d.coins : 'n' + l.length; })()`);
    await sleep(600);
    check(await kept() === 444, `before the price: ${await kept()}`);
    await t.eval('G.game.run.coins -= 300; G.game.boonSoon(); setTimeout(() => G.game.offerBuffs(true), 60); 1');
    await t.until("G.game.state === 'buff' && document.querySelectorAll('.bs-cards .card').length > 0", 8000);
    await sleep(2600);
    check(await coins(t) === 144 && await kept() === 444, `the boon paid for and not picked: ${await coins(t)} carried, the host keeps ${await kept()}`);
    const nb = await t.eval('[...G.player.buffs.values()].reduce((a, b) => a + b, 0)');
    await t.eval('G.ui._buffApi.pick(0); 1');
    await t.until(`[...G.player.buffs.values()].reduce((a, b) => a + b, 0) === ${nb + 1}`, 5000);
    await sleep(900);
    check(await kept() === 144, `picked: the host keeps ${await kept()}`);
    await sleep(1000);
    check(!h.errs.length && !g.errs.length && !tErrs.length && !t.errs.length, 'no errors ' + h.errs.concat(g.errs, tErrs, t.errs).slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nREJOIN TEST FAILED (${fails.length})` : '\nREJOIN TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
