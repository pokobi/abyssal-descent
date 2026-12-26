'use strict';
// Three friends in real pages (the same without a browser, more of it: coopread3_check.js). Everyone down, the host still reading the result:
// the guests stay in the room, and back in the hall before the host each sees the other there; then a second run, left by the host to go on
// with later: its page, loaded again, has the run counted with each friend and what was gathered in it; so have the guests'.
// Sound off, nothing drawn.   COOP_PORT=n node tests/coop/coopread3_test.js      (about two minutes)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 10063;
const H = 'HHHHKK22', A = 'AAAAKK33', B = 'BBBBKK44';
const PREP = `try { G.save.data.settings.volume = 0; G.sfx.setVolume(0); } catch (e) {} G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null;
  clearInterval(window.__keep); window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } G.player.invulnT = 1; }, 150); 1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [], errs = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, e) => JSON.parse(await p.eval(`JSON.stringify(${e})`));
  try {
    const open = async (q) => { const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1&local=1&${q}`); await p.until('window.G && G.Coop && G.Lobby && G.Lobby.active', 150000); await p.booted(); await p.eval(PREP); return p; };
    const h = await open(`room=${H}&host=1&fid=${H}&name=Host`), a = await open(`join=${H}&fid=${A}&name=Ann`), b = await open(`join=${H}&fid=${B}&name=Ben`), all = [h, a, b];
    for (const p of all) await p.until('G.Coop._inRoom && G.Coop.players.size === 3 && G.Coop.hall', 60000);
    const down = async () => {
      await h.eval('G.Coop.begin(); 1');
      for (const p of all) await p.until('G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world' + (p === h ? '' : ' && G.Coop.fpOk !== undefined'), 90000); // (fpOk: the host's world held against one's own - a guest's word only)
      for (const p of all) { await p.running(null, 90000); await p.eval('G.game.dev = { god: true, speed: 1, freeze: true }; 1'); }
      await sleep(3500);
    };
    await down();
    await h.eval("G.Coop.send({ t: 'wipe' }); G.Coop.ended('全滅', ''); 1");
    for (const p of [a, b]) await p.until("!!document.getElementById('coop-tohall')", 15000);
    await sleep(3000);
    const w = [await J(h, '[G.Coop.players.size, G.Coop.pend.size]'), await J(a, '[G.Coop.players.size, !!G.Coop.lateInfo]'), await J(b, '[G.Coop.players.size, !!G.Coop.lateInfo]')];
    check(JSON.stringify(w) === '[[3,0],[3,false],[3,false]]', 'everyone down, the host at the result: the three still in one room ' + JSON.stringify(w));
    for (const p of [a, b]) await p.eval("document.getElementById('coop-tohall').click(); 1");
    for (const p of [a, b]) await p.until('G.Coop.hall', 40000);
    // (both come in on the one spot, and one who stands where you stand is not drawn around your eyes: one of them goes a few steps off)
    await b.eval('(() => { const P = G.player, O = G.Lobby.LAYOUT.origin; P.pos.set(3 + O.x, 0.001, 3 + O.z); P.vel.set(0, 0, 0); })(); 1');
    await sleep(2500);
    const see = (id) => `(() => { const K = G.Coop, rp = K.players.get(${id}); return { in: !!rp, here: !!rp && K.samePlace(rp), body: !!(rp && rp.body && rp.body.root.visible), panel: document.querySelectorAll('#coop-hall .hl-p:not(.empty)').length }; })()`;
    const sa = await J(a, see(2)), sb = await J(b, see(1));
    check([sa, sb].every((s) => s.in && s.here && s.body), 'the two back in the hall before the host: each sees the other there ' + JSON.stringify([sa, sb]));
    check(await h.eval("G.game.state === 'modal' && !!document.getElementById('coop-tohall') && !G.Coop.hall"), 'the host still at its result');
    await h.eval("document.getElementById('coop-tohall').click(); 1"); await h.until('G.Coop.hall', 40000); await sleep(1500);
    const n = []; for (const p of all) n.push(await p.eval('G.Coop.players.size')); check(n.join() === '3,3,3', 'the host back too: three in one hall ' + n.join());
    // ---------------- a second run, left to go on with later
    const r1 = await J(h, `[G.Coop.FriendRec.raw('${A}').n, G.Coop.FriendRec.raw('${B}').n]`); check(r1.join() === '1,1', 'the first run counted with each ' + r1.join());
    await down();
    check(await h.eval('G.Coop.keptRun()'), "the host's record stands: it can be gone on with");
    const p0 = await h.eval(`G.Coop.FriendRec.raw('${A}').p`);
    errs.push(...h.errs); await h.eval('window.__old = 1; setTimeout(() => G.game.leaveRun(), 50); 1');
    await h.until('!window.__old && window.G && G.Coop && G.Coop.FriendRec && G.Lobby && G.Lobby.active', 150000);
    const q = await J(h, `['${A}', '${B}'].map((c) => { const s = G.Coop.FriendRec.raw(c); return [s.n, s.h.map((x) => x.e).join(''), s.p]; })`);
    check(q.every((x) => x[0] === 2 && x[1] === 'qd') && q[0][2] > p0 + 2, `left by the host: the second one counted with each, its time kept ${JSON.stringify(q)} (before ${p0})`);
    await a.until("!!document.getElementById('coop-tohall')", 20000);
    const ga = await J(a, `(() => { const s = G.Coop.FriendRec.raw('${H}'); return [s.n, s.h.map((x) => x.e).join('')]; })()`);
    check(ga[0] === 2, "the guest's own count: the same two " + JSON.stringify(ga));
    for (const p of all) errs.push(...p.errs); const e = errs.filter((x) => !/peerjs|cdn\.jsdelivr|favicon/i.test(x)); check(!e.length, 'no errors on the pages ' + e.slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nall ok'); process.exit(fails.length ? 1 : 0);
})();
