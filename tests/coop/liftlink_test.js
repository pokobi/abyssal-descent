'use strict';
// The lift of the hall for a room come into otherwise than from the hall (js/coop/hall.js syncHooks): by a link, and into a friend's run
// under way. Its seams were set only while the hall stood already, so the first to step on was told to nobody and the others waited for it
// for good - or it went down by itself.
//   by a link   the guest on the lift alone: the host is told, nobody goes; the host on it too: both go down
//   by the run  a host gone down alone, a friend come in on the way, the run lost: back in the hall the host on the lift alone goes nowhere
//               and the guest is told; the guest on it too: both go down again
//   COOP_PORT=n node tests/coop/liftlink_test.js [link|run]       (both: some four minutes)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const { INIT } = require('./fullrun');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 9511, BOT = fs.readFileSync(path.join(__dirname, 'runbot.js'), 'utf8');
const PART = process.argv[2] || '';
const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const HALL = '!!(G.Lobby && G.Lobby.active) && !G.Coop.live && G.game.stage === "lobby"', DOWN = '!!G.game.run && !G.game.run.lobby && !(G.Lobby && G.Lobby.active) && G.game.area === 1 && !G.game._warming && !G.game.transitioning';
const SEES = 'JSON.stringify({ seams: !!G.Lobby.hooks.canDescend, on: G.Lobby.liftState().on, all: G.Lobby.hooks.canDescend ? G.Lobby.hooks.canDescend() : "alone", rdy: [...G.Coop.players.values()].map((q) => [q.id, q.rdy ? 1 : 0]) })';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000); let n = 0;
  const open = async (room, i) => {
    const p = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}${i ? '' : '&host=1'}&name=${i ? 'Guest' : 'Host'}&local=1&lat=40&jit=20&pc=1`, INIT);
    await p.booted(); await p.until(i ? 'window.G && G.Coop && G.Coop.id > 0' : 'window.G && G.Coop && G.Coop.role === "host"', 90000);
    await p.eval(`(0, eval)(${JSON.stringify(BOT)}); G.game.dev = { god: true, speed: 2 }; window.__r0 = G.renderer.render; G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; __rb.start({ id: ${i}, lift: false }); 1`); return p;
  };
  const step = (p, on) => p.eval(`__rb.opt.lift = ${on}; 1`), sees = async (p) => JSON.parse(await p.eval(SEES)), rdy = (s, id) => (s.rdy.find((q) => q[0] === id) || [])[1];
  // a on the lift alone, b told of it and neither gone; then b too, and both down
  const both = async (a, b, ia, ib, what) => {
    await step(a, true); await a.until('G.Lobby.liftState().on', 30000); await sleep(5000);
    const sa = await sees(a), sb = await sees(b); console.log('     ' + JSON.stringify([sa, sb]));
    check(sa.seams && sb.seams, `${what}: the lift waits for everyone on both pages`);
    check(rdy(sb, ia) === 1 && rdy(sb, ib) !== 1, `${what}: the one on it is known to the other`);
    check(await a.eval(HALL) && await b.eval(HALL), `${what}: alone on it, nobody goes`);
    await step(b, true); let ok = true; try { await Promise.all([a.until(DOWN, 40000), b.until(DOWN, 40000)]); } catch (e) { ok = false; console.log('     ' + JSON.stringify([await sees(a), await sees(b)])); }
    check(ok, `${what}: both on it, both go down`); await step(a, false); await step(b, false); return ok;
  };
  const code = (p) => p.eval('G.Coop.code');
  const said = async (...L) => { for (const p of L) for (const x of JSON.parse(await p.eval('JSON.stringify(__rb.log.splice(0))'))) console.log('     ' + (p === L[0] ? 'host ' : 'guest ') + x); };
  try {
    if (PART !== 'run') {
    const h = await open('LK' + Math.random().toString(36).slice(2, 5).toUpperCase(), 0), g = await open(await code(h), 1);
    await sleep(2500); await both(g, h, 1, 0, 'come in by a link');
    await g.eval("window.onbeforeunload = null; G.game.debug = true; setTimeout(() => { location.href = 'about:blank'; }, 30); 1"); await h.eval("window.onbeforeunload = null; G.game.debug = true; setTimeout(() => { location.href = 'about:blank'; }, 30); 1"); await sleep(2500);
    }
    if (PART !== 'link') {
    const h2 = await open('LR' + Math.random().toString(36).slice(2, 5).toUpperCase(), 0);
    await step(h2, true); await h2.until(DOWN, 60000); await step(h2, false); check(true, 'the host gone down alone');
    const g2 = await open(await code(h2), 1); await g2.until('G.Coop.live && !G.game.run.lobby && !G.game._warming && !G.game.transitioning && G.game.state === "playing" && G.game.time > 1', 90000); // (nothing hurts one whose area is still being made ready behind the black)
    check(await h2.eval('G.Coop.live && G.Coop.players.size === 2'), 'a friend come into its run'); await sleep(2000);
    // (nobody left up: the guest first, then the host. Each gets up by nothing)
    for (const p of [g2, h2]) await p.eval('G.player.revives = 0; 1'); for (const p of [g2, h2]) check(await p.eval('__rb.fall()'), (p === h2 ? 'the host' : 'the guest') + ' struck down');
    let back = true; try { await Promise.all([h2.until(HALL, 60000), g2.until(HALL, 60000)]); } catch (e) { back = false; console.log('     ' + JSON.stringify([await h2.eval('JSON.stringify(__rb.snap())'), await g2.eval('JSON.stringify(__rb.snap())')]).slice(0, 900)); }
    await said(h2, g2); check(back, 'the run lost, both back in the hall'); await sleep(2500);
    if (back) await both(h2, g2, 0, 1, 'after a run a friend came into');
    n = [h2, g2].reduce((s, p) => s + p.errs.filter((x) => !/peerjs|cdn\.jsdelivr|favicon|ERR_/i.test(x)).length, 0); check(n === 0, 'no error on either page' + (n ? ': ' + h2.errs.concat(g2.errs).join(' | ').slice(0, 400) : ''));
    }
  } catch (e) { console.error(e); fails.push(e.message); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nLIFT LINK TEST: ${fails.length} failed` : '\nLIFT LINK TEST PASSED'); process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
