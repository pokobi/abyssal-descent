'use strict';
// What real play does to a room: bad messages, a tab put away and brought back (guest and host), a lost drawing context, a reload, joining
// while the others change area / stand in a room / fight a guardian, a full room, another build, a broker that never answers (and its script
// blocked), a closed channel,
// the host gone. Three pages: Host, G1, G2 (G2 draws for real, for the lost context).
//   node tests/coop/robust_test.js [sections]     only the sections whose names hold one of these words, by commas (or ONLY=...); 'boss' is the
//                                                 guardian fight. The room of three is made first whatever is asked
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9951;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const ONLY = (process.env.ONLY || process.argv[2] || '').split(',').filter(Boolean).map((k) => (k === 'boss' ? 'guardian fight' : k));
  const sec = async (name, fn) => { if (ONLY.length && name !== 'setup' && !ONLY.some((k) => name.includes(k))) return; console.log('-- ' + name); try { await fn(); } catch (e) { check(false, `${name}: ${String(e.message || e).slice(0, 300)}`); } };
  const tq = '&local=1&lat=30&jit=10', room = 'Q' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${tq}`;
  const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
  const gt = (pg) => pg.eval('G.game.time');
  // (a page put away: all of its script held where it stands - timers, frames, messages wait - as a phone does to a browser behind another app)
  const freeze = async (pg, ms) => { await pg.send('Debugger.enable'); pg.send('Debugger.pause'); await sleep(ms); await pg.send('Debugger.resume'); await pg.send('Debugger.disable'); };
  const play = 'G.ui.clearScreen(); G.game.state = "playing"; 1';
  const errN = (pgs) => pgs.reduce((a, p) => a + p.errs.length, 0);
  // G2's page is ended, and its place let go of by the host. (a page ended by this tool says no word as it goes, unlike one a player closes: its
  // silence is waited out - 8 s, but up to 38 s for one that had only just come in and was still building the area (core.js waitT). A new G2
  // before that is one too many in a room of three, and is rightly told so: with a fixed wait of 9.5 s this went by how long the area took)
  const leave = async (pg) => { const id = await pg.eval('G.Coop.id'); await pg.close(); await h.until(`!G.Coop.players.has(${id}) && !G.Coop.pend.has(${id})`, 45000); };
  const newErrs = (pg, n0) => pg.errs.slice(n0).join(' | ').slice(0, 400);
  // a guest page that joins (or a fresh page that is told to join later: join=false)
  const guest = async (n, join) => {
    const pg = await ch.page(join === false ? `http://127.0.0.1:${PORT}/index.html?hall=1&name=${n}${tq}` : url(n));
    await pg.booted();
    return pg;
  };
  const seesSame = async (h, g) => {
    const a = await h.eval('G.game.area + ":" + G.game.stage'), b = await g.eval('G.game.area + ":" + G.game.stage');
    return [a === b, a, b];
  };
  let h, g1, g2;
  try {
    await sec('setup', async () => {
      h = await ch.page(url('Host', true));
      await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
      await h.booted();
      await sleep(300);
      const st = "JSON.stringify(window.G && G.Coop ? { id: G.Coop.id, role: G.Coop.role, inRoom: !!G.Coop._inRoom, net: !!G.Coop.net, ver: window.BUILD, err: (document.getElementById('cl-err') || {}).textContent, players: [...G.Coop.players.values()].map((p) => [p.id, p.name]), st: G.game.state } : 'no G')";
      const why = async (e) => { for (const [n, p] of [['host', h], ['G1', g1], ['G2', g2]]) if (p) console.log(n, await p.eval(st).catch((x) => x.message)); throw e; };
      g1 = await guest('G1'); await g1.until('window.G && G.Coop && G.Coop.id >= 1', 90000).catch(why);
      g2 = await guest('G2');
      await g2.until('window.G && G.Coop && G.Coop.id >= 1 && G.Coop.players.size === 3', 90000).catch(async (e) => {
        const st = "JSON.stringify(window.G && G.Coop ? { id: G.Coop.id, role: G.Coop.role, inRoom: !!G.Coop._inRoom, net: !!G.Coop.net, err: (document.getElementById('cl-err') || {}).textContent, players: [...G.Coop.players.values()].map((p) => [p.id, p.name]), st: G.game.state } : 'no G')";
        console.log('G2', await g2.eval(st).catch((x) => x.message), 'host', await h.eval(st).catch((x) => x.message), 'G1', await g1.eval(st).catch((x) => x.message));
        throw e;
      });
      await h.eval(off); await g1.eval(off);
      await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
      for (const g of [g1, g2]) await g.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
      for (const pg of [h, g1, g2]) await pg.running();
      for (const g of [g1, g2]) await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
      await sleep(2000);
      check(await g1.eval('G.Coop.fpOk') && await g2.eval('G.Coop.fpOk'), 'three in the room, the same world');
    });

    if (fails.length) throw new Error('the room was not made: nothing else can be checked');
    await sec('bad messages', async () => {
      // every kind the page knows, with nothing in it; then junk. The loop must go on. ('bye' is a guest leaving by its own will: it is let go of, as it asks)
      const junk = "[null, 7, 'x', [], {}, { t: 'zz' }, { t: 'hit', h: [[99999, 5, 0, 0, 0, 0], [-40, 5, 0, 0, 0, 0]] }, { t: 'need', id: 123456 }, { t: 'p', i: 77 }, { t: 'sh', i: 1, a: [0, 0, 0] }]";
      const hostSkip = "['engage', 'gate', 'trap', 'hi', 'bye']", guestSkip = "['no', 'room', 'roster', 'late', 'area', 'wipe', 'won', 'go', 'gone', 'diff']";
      const feed = (from, skip) => `(() => { const K = G.Coop, n0 = K.net, skip = ${skip}; let thrown = 0;
        const all = Object.keys(K.handlers).filter((k) => !skip.includes(k)).map((t) => ({ t })).concat(${junk});
        for (const m of all) { try { K.net.onmsg(${from}, m); } catch (e) { thrown++; } }
        return JSON.stringify({ n: all.length, thrown, net: K.net === n0, live: K.live }); })()`;
      const t0 = await gt(h), e0 = h.errs.length;
      const r = JSON.parse(await h.eval(feed(1, hostSkip)));
      check(r.thrown === 0 && r.net && r.live, `the host takes ${r.n} empty / broken messages without an exception escaping (${r.thrown})`);
      const st = JSON.parse(await h.eval('JSON.stringify({ won: !!G.game.won, area: G.game.area, stage: G.game.stage, rec: !!localStorage.getItem(G.game.runKey()) })'));
      check(!st.won && st.area === 1 && st.stage === 'combat' && st.rec, 'and its run stands as it stood, its record with it ' + JSON.stringify(st));
      // (a guest hears only the host, whose version was checked: it gets the junk, kinds it does not know, fields left out and foes it never had - not every kind of the host's empty)
      const r2 = JSON.parse(await g1.eval(feed(0, "Object.keys(G.Coop.handlers)")));
      check(r2.thrown === 0 && r2.net && r2.live, `a guest takes ${r2.n} empty / broken messages without an exception escaping (${r2.thrown})`);
      await h.eval(play); await g1.eval(play);
      await sleep(2500);
      check(await gt(h) > t0 + 1, 'the host\'s world still runs');
      const who = "JSON.stringify([...G.Coop.players.values()].map((p) => [p.id, p.name, Math.round(performance.now() - p.seen)]))";
      check(await h.eval('G.Coop.players.size') === 3 && await g1.eval('G.Coop.players.size') === 3, 'nobody was lost over it ' + await h.eval(who) + ' / ' + await g1.eval(who));
      console.log(`     (caught and logged: host ${h.errs.length - e0}) ${newErrs(h, e0).slice(0, 300)}`);
      h.errs.length = 0; g1.errs.length = 0; g2.errs.length = 0;
    });

    await sec('a guest\'s tab away for 4 s', async () => {
      await freeze(g1, 4000);
      await sleep(2500);
      check(await h.eval('G.Coop.players.size') === 3, 'the host still has the guest');
      check(await g1.eval('G.Coop.live && G.Coop.players.has(0)'), 'the guest still has the host');
      const d = await h.eval('(() => { const rp = G.Coop.players.get(1); return rp ? rp.to.distanceTo(G.Coop._g1 || rp.to) : -1; })()');
      const mine = await g1.eval('JSON.stringify([G.player.pos.x, G.player.pos.y, G.player.pos.z])');
      const there = await h.eval('(() => { const rp = G.Coop.players.get(1); return JSON.stringify(rp ? [rp.to.x, rp.to.y, rp.to.z] : null); })()');
      const a = JSON.parse(mine), b = JSON.parse(there);
      check(b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1.5 && d >= 0, `the host sees the guest where the guest is (${a.map(Math.round)} / ${b && b.map(Math.round)})`);
    });

    await sec('the host\'s tab away for 5 s', async () => {
      // (the longest its page stood still is told by its own frames: the word to stop reaches a busy page late, and until then it runs on)
      await h.eval('window.__gap = 0; window.__gapOn = true; let was = performance.now(); (function look() { const n = performance.now(); window.__gap = Math.max(window.__gap, n - was); was = n; if (window.__gapOn) requestAnimationFrame(look); })(); 1');
      const at = () => h.eval('JSON.stringify([G.game.time, performance.now(), window.__gap])').then(JSON.parse);
      const [t0, w0] = await at();
      await freeze(h, 5000); await sleep(300);
      const [t1, w1, gap] = await at(), awake = (w1 - w0 - gap) / 1000; await h.eval('window.__gapOn = false; 1');
      // (at most 1 s caught up at once (core.js), and the time its page was awake; the 5 s away must not all come at once)
      check(gap > 3000 && t1 - t0 < awake + 1.4, `the host's world did not run on through the time away in one jump (${(t1 - t0).toFixed(2)} s of game time, ${awake.toFixed(2)} s awake, away for ${(gap / 1000).toFixed(2)} s)`);
      for (const g of [g1, g2]) check(await g.eval('G.Coop.live && G.Coop.players.has(0) && !/切れ|外れ/.test(document.getElementById("coop-back").textContent)'), 'a guest waited for the host');
      await sleep(3000);
      const hp = await h.eval('JSON.stringify([G.player.pos.x, G.player.pos.y, G.player.pos.z].map(Number.isFinite))');
      check(hp === '[true,true,true]', 'the host stands somewhere');
      const a = await h.eval('G.enemies.list.filter((e) => e.alive && !e.custom).length'), b = await g1.eval('G.enemies.list.filter((e) => e.alive && !e.custom).length');
      check(Math.abs(a - b) <= 1, `the guest sees the host's foes again (${a} / ${b})`);
    });

    await sec('a guest loses its drawing context', async () => {
      const e0 = h.errs.length + g1.errs.length, t0 = await gt(h);
      await g2.eval("(() => { const x = G.renderer.getContext().getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return !!x; })()");
      await sleep(4000);
      check(h.errs.length + g1.errs.length === e0, 'no errors on the host or the other guest ' + newErrs(h, 0) + newErrs(g1, 0));
      check(await gt(h) > t0 + 2, 'the host\'s world runs on');
      check(await h.eval('G.Coop.players.size') === 3 && await h.eval('performance.now() - G.Coop.players.get(2).seen < 1500'), 'the guest without a context still talks to the host');
      console.log('     (on that guest: ' + g2.errs.slice(0, 3).join(' | ').slice(0, 300) + ')');
    });

    await sec('a guest reloads its page', async () => {
      const e0 = h.errs.length + g1.errs.length;
      g2.errs.length = 0;
      await g2.send('Page.reload', { ignoreCache: false });
      await sleep(1000);
      await g2.booted();
      await g2.until('G.Coop && G.Coop.live && G.game.run && G.Coop.fpOk !== undefined', 60000);
      const err = await g2.eval('(document.getElementById("cl-err") || {}).textContent || ""');
      check(!/満員/.test(err), 'the reloading guest is not turned away as one too many ' + err);
      check(await g2.eval('G.Coop.fpOk'), 'it comes back into the same world');
      await sleep(1500);
      check(await h.eval('G.Coop.players.size') === 3, `the host counts three, not four (${await h.eval('G.Coop.players.size')})`);
      check(await g1.eval('[...G.Coop.players.values()].filter((p) => p.name === "G2").length') === 1, 'the other guest sees it once');
      check(h.errs.length + g1.errs.length === e0, 'no errors on the others');
      await g2.eval(off);
    });

    await sec('a guest away for 12 s', async () => {
      // (the mark of the page as it is: the way back loads it afresh, and may have done so before the question below is asked)
      await g1.eval('window.__old = 1');
      await freeze(g1, 12000);
      await sleep(1000);
      check(await h.eval('!G.Coop.players.has(1)'), 'the host let the silent guest go');
      check(await g2.eval('!G.Coop.players.has(1)'), 'and the other guest heard of it');
      await g1.until('document.getElementById("coop-back").style.display === "flex"', 25000);
      const txt = await g1.eval('document.getElementById("coop-back").textContent');
      check(/ランに戻る|切れた/.test(txt) && /つなぎ直している/.test(txt), 'the guest that came back is told its line was cut, and that it is being mended: ' + txt.slice(0, 80));
      // (nothing pressed: it goes back in by itself)
      await g1.until('!window.__old && !!window.G', 30000);
      await g1.booted();
      await g1.until('G.Coop && G.Coop.live && G.game.run && G.Coop.fpOk !== undefined', 60000);
      await g1.eval(off);
      const [same, a, b] = await seesSame(h, g1);
      check(same && await g1.eval('G.Coop.fpOk'), `back in the same area and world (${a} / ${b})`);
      check(await h.eval('G.Coop.players.size') === 3, 'three again');
    });

    await sec('joining while the others change area', async () => {
      await leave(g2);
      check(await h.eval('G.Coop.players.size') === 2, 'G2 gone');
      g2 = await guest('G2', false);
      await g2.eval(off);
      await h.eval(`G.ui.clearScreen(); G.game.state = 'playing'; G.game.transitioning = false; G.Coop.go(G.game.area + 1, 'combat'); 1`);
      await sleep(250);
      await g2.eval(`G.Coop.open('${room}', false, 'G2'); 1`);
      // (a newcomer to a run under way stands in a hall of its own and comes in by its lift - G.Coop.lateEnter is what the lift calls (hall.js) -
      // as soon as it can, while the others still go)
      await g2.until('!!G.Coop.lateInfo && G.Coop.hall', 30000);
      console.log('     (the host still on its way when the newcomer pressed: ' + await h.eval('!!G.game.transitioning || !!G.game._warming') + ')');
      await g2.eval("G.Coop.lateEnter(); 1");
      await h.running(); await g2.until('G.Coop.live && G.game.run && !G.game.transitioning && !G.game._warming', 60000);
      await sleep(3000);
      const [same, a, b] = await seesSame(h, g2);
      check(same && await g2.eval('G.Coop.fpOk'), `the newcomer lands in the area the others went to (${a} / ${b})`);
      const fa = await h.eval('G.enemies.list.filter((e) => e.alive && !e.custom).length'), fb = await g2.eval('G.enemies.list.filter((e) => e.alive && !e.custom).length');
      check(Math.abs(fa - fb) <= 1, `and sees the same foes (${fa} / ${fb})`);
    });

    await sec('joining while the others stand in a shop', async () => {
      await leave(g2);
      await h.eval(`G.ui.clearScreen(); G.game.state = 'playing'; G.game.transitioning = false; G.Coop.go(G.game.area + 1, 'shop'); 1`);
      await h.running(); await sleep(1000);
      g2 = await guest('G2');
      await g2.until('G.Coop.live && G.game.run && G.Coop.fpOk !== undefined && !G.game.transitioning', 60000);
      await g2.eval(off);
      const [same, a, b] = await seesSame(h, g2);
      check(same && await g2.eval('G.Coop.fpOk'), `the newcomer is in the shop too (${a} / ${b})`);
    });

    await sec('joining in the middle of a guardian fight', async () => {
      await leave(g2);
      await h.eval(`G.ui.clearScreen(); G.game.state = 'playing'; G.game.transitioning = false; G.Coop.go(G.game.area + 1, 'boss'); 1`);
      await h.running(); await g1.until('G.game.stage === "boss" && !G.game.transitioning', 30000);
      await sleep(800);
      for (const pg of [h, g1]) await pg.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.player.pos.set(G.world.arenaCenter.x, 0.1, (G.world.ledgeZ || G.world.arenaD) - 6); G.player.vel.set(0, 0, 0); G.player.grounded = true; 1");
      await h.until('!!G.bosses.active && G.game.bossEngaged', 30000);
      await sleep(3000);
      g2 = await guest('G2');
      await g2.until('G.Coop.live && G.game.run && G.Coop.fpOk !== undefined && !G.game.transitioning', 60000);
      await g2.eval(off);
      await g2.until('!!G.bosses.active', 15000).catch(() => {});
      const hb = await h.eval('G.bosses.active ? G.bosses.active.def.id + ":" + Math.round(G.bosses.active.hp / G.bosses.active.maxHp * 100) : ""');
      const gb = await g2.eval('G.bosses.active ? G.bosses.active.def.id + ":" + Math.round(G.bosses.active.hp / G.bosses.active.maxHp * 100) : ""');
      check(hb && hb.split(':')[0] === gb.split(':')[0], `the newcomer sees the guardian (${hb} / ${gb})`);
      // (the fight is the host's: a newcomer is brought to the hall's door, as the others were when it began, and steps in itself - its own bossEngaged comes then)
      check(await g2.eval('G.player.pos.distanceTo(G.world.arenaCenter) < 45'), 'and is brought to the hall ' + await g2.eval('Math.round(G.player.pos.distanceTo(G.world.arenaCenter))'));
      const [same, a, b] = await seesSame(h, g2);
      check(same, `in the same hall (${a} / ${b})`);
    });

    await sec('a full room', async () => {
      // (jw: the page's own wait for the host, 25 s, cut to 6 s here)
      const x = await ch.page(url('X') + '&jw=6000'); await x.booted();
      await x.until('/満員/.test(document.getElementById("cl-err").textContent)', 25000).catch(() => {});
      check(/満員/.test(await x.eval('document.getElementById("cl-err").textContent')), 'a fourth is told the room is full');
      // (its wait was not over with the answer: 'no answer from the other side' came over the reason once it had run out)
      await sleep(10000);
      const why = await x.eval('document.getElementById("cl-err").textContent');
      check(/満員/.test(why), 'and still reads so once its own wait has run out: ' + why);
      check(await h.eval('G.Coop.players.size') === 3, 'and the three stay three');
      await x.close();
    });

    await sec('another version', async () => {
      const v = await guest('V', false);
      await v.eval(`window.BUILD = 'other'; G.Coop.open('${room}', false, 'V'); 1`);
      await v.until('/版が違う/.test(document.getElementById("cl-err").textContent)', 20000).catch(() => {});
      check(/版が違う/.test(await v.eval('document.getElementById("cl-err").textContent')), 'another build is told so: ' + await v.eval('document.getElementById("cl-err").textContent'));
      // trying again from the same page starts over clean (a new page load), instead of wrapping the game twice
      await v.eval(`G.Coop.open('${room}', false, 'V'); 1`).catch(() => {});
      await sleep(1500);
      await v.booted();
      await v.until('G.Coop && G.Coop.role === "guest" && (document.getElementById("cl-err").textContent.length > 0 || !!document.querySelector(".lb-steps li.now"))', 30000).catch(() => {});
      check(await v.eval('document.querySelectorAll("#coop-chat").length <= 1 && document.querySelectorAll("#coop-hud").length === 1 && (G.Coop._opens || 1) === 1'), 'the second try is a clean start (no doubled parts)');
      await v.close();
      await sleep(500);
      check(await h.eval('G.Coop.players.size') === 3, 'the room is untouched');
    });

    await sec('a broker that never answers', async () => {
      // (the network of the real game - PeerJS - on these pages, put in place before the page runs: a broker that never answers, then its
      // script not to be had. Nothing leaves the machine either way)
      const stub = "window.Peer = function () { const o = { on() { return o; }, destroy() {}, reconnect() {}, connect() { return { on() {} }; } }; return o; };";
      const at = async (nm, pre, block) => {
        const p = await ch.page('about:blank');
        if (block) { await p.send('Network.enable'); await p.send('Network.setBlockedURLs', { urls: ['*peerjs*'] }); }
        if (pre) await p.send('Page.addScriptToEvaluateOnNewDocument', { source: pre });
        await p.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?net=peer&name=${nm}` });
        await p.booted();
        return p;
      };
      const p1 = await at('PG', stub);
      await p1.eval("CoopNet.WAIT = 2500; G.Coop.open('ZZZZZ', false, 'PG'); 1");
      await p1.until('/ネットワークに接続できない/.test(document.getElementById("cl-err").textContent)', 12000).catch(() => {});
      const t1 = await p1.eval('document.getElementById("cl-err").textContent');
      check(/ネットワークに接続できない/.test(t1), `joining with no answer from the broker ends in a message (${t1.slice(0, 60)})`);
      await p1.close();
      const p2 = await at('PN', '', true);
      await p2.eval("CoopNet.WAIT = 2500; G.Coop.open('ZZZZZ', false, 'PN'); 1").catch(() => {});
      await p2.until('/ネットワークに接続できない/.test(document.getElementById("cl-err").textContent)', 12000).catch(() => {});
      const t2 = await p2.eval('document.getElementById("cl-err").textContent');
      check(/ネットワークに接続できない/.test(t2) && !(await p2.eval('!!window.__loadFail')), `no PeerJS (its script blocked) ends in a message, not in "the game did not load" (${t2.slice(0, 60)})`);
      await p2.close();
    });

    await sec('a channel that closes', async () => {
      const e0 = errN([h, g2]);
      // what PeerJS reports when the line to a guest closes: the host lets it go at once, the rest go on
      const id1 = await h.eval('[...G.Coop.players.values()].find((p) => p.name === "G1").id');
      await h.eval(`G.Coop.net.onleave(${id1}); 1`);
      await sleep(1500);
      check(await h.eval(`!G.Coop.players.has(${id1})`) && await g2.eval(`!G.Coop.players.has(${id1})`), 'the host lets the guest go and the other guest hears of it');
      check(await g2.eval('G.Coop.live && G.Coop.players.has(0)'), 'the other guest plays on');
      // (let go of by the host, the guest finds its line cut and comes back by itself - its page loaded again: back.js)
      await g1.until('window.G && G.Coop && G.Coop.live && G.Coop.players.has(0) && G.game.state === "playing"', 90000).catch(() => {});
      check(await g1.eval('!!(G.Coop.live && G.Coop.players.has(0))').catch(() => false) && await h.eval('[...G.Coop.players.values()].some((p) => p.name === "G1")'), 'and it comes back into the run by itself');
      // and on the guest's side, its line to the host closing
      const txt = await g1.eval('(() => { const b = document.getElementById("coop-back"); G.Coop.net.onleave(0); return b.style.display + " " + b.textContent; })()');
      check(/flex/.test(txt) && /切れ/.test(txt) && /降下口へ戻る/.test(txt), 'the guest is told the line to the host closed: ' + txt.slice(0, 90));
      check(errN([h, g2]) === e0, 'no errors on the others');
      await g1.close();
    });

    await sec('the host gone', async () => {
      // (a page that was clicked in asks before it closes: not here)
      await h.eval('G.game.debug = true; 1'); await h.close();
      // (a page that closes says so on its way out, and may be back: the guest waits for it, told how long, and may go at any time)
      const said = 'document.getElementById("coop-back").style.display === "flex" && /切れ/.test(document.getElementById("coop-back").textContent)';
      await g2.until(said, 40000).catch(() => {});
      const w = await g2.eval('document.getElementById("coop-back").textContent');
      check(await g2.eval(said) && /あと \d:\d\d/.test(w) && /降下口へ戻る/.test(w), 'a guest is told the host is cut off, and waits for it: ' + w.slice(0, 90) + (await g2.eval(said) ? '' : ' ' + await g2.eval('JSON.stringify({ live: G.Coop.live, cut: G.Coop._cut && { over: G.Coop._cut.over, note: G.Coop._cut.note }, n: G.Coop.players.size, state: G.game.state, url: location.search })')));
      // (out of the wait: what the run was worth first, then the way to the hall)
      await g2.eval('document.querySelector("#coop-back [data-bk=hall]").click(); 1');
      await g2.until('!!document.querySelector("#coop-back .ne-room.out .btn")', 5000);
      await g2.eval('document.querySelector("#coop-back .ne-room.out .btn").click(); 1');
      await sleep(1500);
      await g2.booted();
      await g2.until('G.Coop && G.Coop.lobbyEl && G.Coop.hall', 30000);
      const lob = await g2.eval('JSON.stringify({ role: G.Coop.role, hall: G.Coop.hall, room: !!G.Coop._inRoom, url: location.search })');
      const L = JSON.parse(lob);
      check(!L.role && L.hall && !L.room && !/room=/.test(L.url), 'leaving goes to a hall of its own, not back into the dead room ' + lob);
    });
    console.log('errors left: host ' + (h ? h.errs.length : '-') + ', G2 ' + (g2 ? g2.errs.length : '-') + ' ' + (g2 ? g2.errs.slice(0, 3).join(' | ').slice(0, 400) : ''));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nROBUST TEST FAILED (${fails.length})` : '\nROBUST TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
