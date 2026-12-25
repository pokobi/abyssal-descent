'use strict';
// The guardian's chests for one whose page is loaded again after its fall, and for one who comes in later: the same chests at the same
// places of the world's list on every page, one's own still one's own to open, and what is in it given once however often one comes and goes.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9987;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'C' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    // (what comes out of chests to this page's player is counted from here on)
    const spy = "(() => { if (window.__got) return 1; window.__got = 0; window.__paid = 0; const s = G.Chest.takeAll; G.Chest.takeAll = function () { const c = G.Chest.open() && G.Inv.openCont, n = c ? c.items.length : 0; s.apply(this, arguments); if (c) window.__got += n - c.items.length; }; G.game.dev = { god: true, speed: 1 }; return 1; })()";
    const play = (p) => p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    const h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const a = await ch.page(url('GuestA'));
    await a.booted();
    await a.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    for (const p of [h, a]) await p.eval(off);
    await h.eval('G.Coop.begin(); 1');
    await a.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const p of [h, a]) { await p.running(); await p.eval(spy); }
    const go = async (n) => {
      await h.eval(`G.game.area = ${n} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await a.eval("G.Coop.fpOk = undefined; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; 1");
      await h.eval(`G.Coop.go(${n}, 'boss'); 1`);
      await a.until(`G.game.area === ${n} && G.game.stage === 'boss' && G.Coop.fpOk !== undefined`, 60000);
      await sleep(500);
      for (const p of [h, a]) await play(p);
      await h.eval('(() => { const w = G.world; G.player.pos.set(w.arenaCenter.x, 0.2, (w.ledgeZ || w.arenaD) - 6); G.player.grounded = true; })(); 1');
      await a.until('!!G.bosses.active', 60000);
      await sleep(1500);
    };
    const kill = () => h.eval('(() => { for (const b of G.bosses.all()) { b.hp = 0; b.kill(); } })(); 1');
    // every chest set down since the area was made: its number, tier, owner, place, whether it is open
    const list = "JSON.stringify(G.world.interactables.map((it, i) => it.type === 'chest' && i >= __N0 ? [i, it.tier, it.owner === undefined ? null : it.owner, Math.round(it.pos.x * 10), Math.round(it.pos.z * 10), it.opened ? 1 : 0] : null).filter(Boolean))";
    let n0 = 0;
    const base = async () => { n0 = await h.eval('G.world.interactables.length'); };
    const L = (p) => p.eval(list.replace('__N0', n0));
    const same = async (p, what) => { let x = '', y = ''; for (let t = Date.now(); Date.now() - t < 8000; await sleep(250)) { x = await L(h); y = await L(p); if (x === y) break; } check(x === y, `${what} (${x}${x === y ? '' : ' / ' + y})`); return JSON.parse(x); };
    const idOf = (p) => p.eval('G.Coop.id');
    // as the game opens one (game.js openChest), past its own word of whose it is
    const open = async (p, i) => (await p.standAt(i)) && p.eval(`(() => { const it = G.world.interactables[${i}]; if (!it || it.type !== 'chest') return 'none'; if (it.opened) return 'open'; if (G.game.mayOpen(it) !== true) return 'locked'; it.opened = true; it.openAnim = 0; if (G.Coop.role === 'host') it.cont = G.Inv.chestLoot(it.tier); it.pay = () => { window.__paid++; }; G.game.spillChest(it); return 'opened'; })()`);
    // (its screen up, the same key again: all of it. chest.js)
    const got = async (p) => { await sleep(1200); await p.eval('G.Chest.takeAll(); 1'); await sleep(300); return JSON.parse(await p.eval('JSON.stringify([window.__got, window.__paid])')); };
    const reload = async (p) => { await p.eval('G.game.debug = true; location.reload(); 1'); };
    const back = async (p) => {
      await sleep(3000);
      await p.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined', 120000);
      await p.eval(off); await p.eval(spy); await p.running(); await play(p);
      check(await p.eval('G.Coop.fpOk') === true, 'the page builds the same world');
    };

    // ---- the chest not opened yet, the page loaded again
    await go(7); await base(); await kill();
    for (const p of [h, a]) await p.until(`${list.replace('__N0', n0)}.length > 30`, 120000);
    let l = await same(a, 'two in the run: the same chests on both pages');
    check(l.length === 2 && l.map((c) => c[2]).join() === '0,1', 'one for each');
    const mine = l.find((c) => c[2] === 1)[0];
    await reload(a); await back(a);
    let id = await idOf(a);
    l = await same(a, 'loaded again after the fall: the same chests are there');
    check(l.length === 2 && l.find((c) => c[0] === mine)[2] === id, `and the one of its own is its own under its new number (${id})`);
    check(await a.eval(`!!G.world.interactables[${mine}]._own`), 'with its ring, its light and its name');

    // ---- one who was not there comes in
    const b = await ch.page(url('GuestB'));
    await back(b);
    l = await same(b, 'one who came in after the fall sees the same chests');
    check(l.length === 2 && !l.some((c) => c[2] === 3 && c[0] === mine), 'and none more for it');
    check(await open(b, mine) === 'locked' && await open(b, l.find((c) => c[2] === 0)[0]) === 'locked', 'those of the ones who are here are not its to open');

    // ---- opened once, whatever comes and goes
    check(await open(a, mine) === 'opened', 'the one back opens its own');
    const g1 = await got(a);
    check(g1[0] > 0 && g1[1] === 1, `and has what is in it (${g1})`);
    await same(b, 'the others see it open');
    await reload(a); await back(a); id = await idOf(a);
    l = await same(a, 'loaded again once more: the same chests');
    check(await open(a, mine) === 'open', 'its own stands open');
    await a.eval(`G.world.interactables[${mine}].opened = false; 1`);
    check(await open(a, mine) === 'opened', '(shut on its page by hand and opened again)');
    const g2 = await got(a);
    check(g2[0] === 0 && g2[1] === 0, `the host gives nothing a second time (${g2})`);

    // ---- cut off while the fall plays out: the chests come as its page is away
    await b.close();
    await go(14); await base(); await kill(); await sleep(400); await reload(a);
    await h.until(`${list.replace('__N0', n0)}.length > 30`, 120000);
    await back(a); id = await idOf(a);
    l = await same(a, 'loaded again while the guardian was falling: the same chests');
    check(l.some((c) => c[2] === id && !c[5]), 'and one of them is its own');
    check(!h.errs.length && !a.errs.length && !b.errs.length, 'no errors ' + h.errs.concat(a.errs, b.errs).slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nCHEST BACK TEST FAILED (${fails.length})` : '\nCHEST BACK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
