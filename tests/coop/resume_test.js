'use strict';
// A shared run goes on after a line is cut (js/coop/back.js), and on another day (hall.js resumeTogether):
//   the guest's page loaded again, and the guest's line cut: its place kept, its card says so, back by itself with what it carried
//   the host's page loaded again: the guest waits, the host gathers it, both go on from the entrance of the area out of the host's record -
//     the lanterns burnt since stay burnt
//   the host leaves on purpose: the guest is told, nothing to wait for; all three records taken: the host is asked which gives way; from the
//     hall the host takes the run up again with the guest in it
//   the 功績 of one run are paid once, however often it is left: what is paid later is only what it is worth more
// A test room on the local test line (cdp.js). Sound off.
//   COOP_PORT=n node tests/coop/resume_test.js            COOP_SHOTS=<folder>: pictures saved there
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8865;
const SHOTS = process.env.COOP_SHOTS || '';
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', room = 'R' + Array.from({ length: 6 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
const play = 'G.ui.clearScreen(); G.game.state = "playing"; 1';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const shot = async (p, name) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await p.frames(4); await p.shot(path.join(SHOTS, name));
    await p.send('Emulation.clearDeviceMetricsOverride'); console.log('     picture', name);
  };
  const url = (n, host) => `http://127.0.0.1:${PORT}/index.html?room=${room}${host ? '&host=1' : ''}&name=${n}&local=1&lat=30&jit=10`;
  const back = "((document.getElementById('coop-back') || {}).style || {}).display === 'flex' ? document.getElementById('coop-back').textContent.replace(/\\s+/g, ' ') : ''";
  const inRun = "window.G && G.Coop && G.Coop.live && G.game.run && !G.game.run.lobby && (G.Coop.role === 'host' || G.Coop.fpOk !== undefined) && !G.game._warming && !G.game.transitioning";
  // (what a player carries, and which run it is in)
  const me = "const P = G.player, R = G.game.run; return { area: G.game.area, cls: P.cls, coins: R.coins, iron: P.buffs.get('d_iron') || 0, rev: P.revives, rid: String(R.rid || '').replace(/\\.g$/, ''), fp: G.Coop.fpOk, n: G.Coop.players.size, seed: G.game.seed }";
  const god = async (p) => { await p.eval(`G.game.debug = true; G.game.dev = { god: true, speed: 1 }; ${play}`); };
  // (the page again, as the browser's reload button does it - the address without the test's room, as a player's has none)
  const reload = (p) => p.eval("G.game.debug = true; window.__old = 1; if (!/host=1/.test(location.search)) history.replaceState(null, '', location.pathname + location.search.replace(/room=[^&]*&?/, '')); location.reload(); 1");
  const fresh = (p) => p.until('!window.__old && !!window.G && !!G.Coop && !!G.game', 60000);
  // (the fights of this run: always 殲滅, on both pages and through every load of them. A seed whose second area was 生存 - over by itself after some
  // 32 s - cleared it in the middle of the test, and what the two carried was no longer what they had been given)
  const init = `(() => { const iv = setInterval(() => { const g = window.G && G.game; if (!g || !g.setupObjective) return; clearInterval(iv); const f = g.setupObjective;
    g.setupObjective = function () { const r = g.arng, w = r.weighted; r.weighted = function (a) { const p = w.apply(r, arguments); return a.length === 4 && a[1] === 'survive' ? 'exterminate' : p; }; try { return f.apply(this, arguments); } finally { r.weighted = w; } }; }, 20); })()`;
  let h, g;
  try {
    h = await ch.page(url('Host', true), init);
    await h.until("window.G && G.Coop && G.Coop.role === 'host' && G.Lobby.active", 150000); await h.booted();
    g = await ch.page(url('Gst'), init);
    await g.until('window.G && G.Coop && G.Coop._inRoom && G.Coop.players.size === 2', 150000); await g.booted();
    await g.eval("G.game.debug = true; G.Lobby.setClass('heavy'); for (let i = 1; i <= 3; i++) G.game.clearRun(i); 1");
    await h.eval("G.game.debug = true; G.Lobby.setDiff({ id: 'hard', lv: 0 }); 1");
    await sleep(800);
    await h.eval('G.Coop.begin(); 1');
    await h.running(null, 90000); await g.running(null, 90000);
    await god(h); await god(g);
    await g.eval("G.game.run.coins = 432; G.player.buffs.set('d_iron', 1); G.player.recalc(); 1");
    await h.eval('G.game.run.coins = 210; 1');
    await sleep(700);
    await h.eval("G.game.transitioning = false; G.Coop.go(2, 'combat'); 1");
    await h.running(null, 90000); await g.until(`G.game.area === 2 && ${inRun}`, 90000);
    await god(h); await god(g); await sleep(700);
    const h0 = await J(h, me), g0 = await J(g, me);
    check(h0.rid && h0.rid === g0.rid, `one run, one number on both pages (${h0.rid} / ${g0.rid})`);
    check(await h.eval('G.game.slot') === 1, 'written to the first empty record of the host');

    // ---- the guest's page loaded again ----
    const card = "(document.getElementById('coop-hud') || {}).textContent || ''";
    await reload(g);
    await h.until(`/切断中/.test(${card})`, 5000).catch(() => {});
    const aw = await J(h, `return { n: G.Coop.players.size, away: G.Coop.away.size, card: ${card} };`);
    check(aw.n === 1 && aw.away === 1 && /Gst/.test(aw.card) && /切断中/.test(aw.card), 'the guest\'s page goes: the host keeps its place and shows it cut off ' + JSON.stringify(aw));
    await shot(h, 'resume_1_away.png');
    await fresh(g); await g.until(inRun, 90000); await god(g); await sleep(800);
    const g1 = await J(g, me);
    check(g1.fp && g1.area === 2 && g1.coins === 432 && g1.iron === 1 && g1.cls === 'heavy' && g1.rid === g0.rid && g1.n === 2, 'loaded again: back in the run by itself with what it carried ' + JSON.stringify(g1));
    check(await h.eval('G.Coop.away.size === 0 && G.Coop.players.size === 2'), 'the host counts it in again, nobody missing');

    // ---- the guest's line cut ----
    await g.eval('window.__old = 1; G.Coop.net.onleave(0); 1');
    const c1 = await g.eval(back);
    check(/接続が切れた/.test(c1) && /あと [12]:\d\d/.test(c1) && /降下口へ戻る/.test(c1) && !/一人で/.test(c1), 'its line cut: it is told, with the time left and the way to its hall: ' + c1.slice(0, 90));
    await shot(g, 'resume_2_cut.png');
    await fresh(g); await g.until(inRun, 90000); await god(g); await sleep(800);
    const g2 = await J(g, me);
    check(g2.coins === 432 && g2.iron === 1 && g2.area === 2 && g2.rid === g0.rid, 'found again: back in the run by itself ' + JSON.stringify(g2));

    // ---- the host's page loaded again: both lanterns fewer since the entrance ----
    await h.eval('G.player.revives = Math.max(0, G.player.revives - 1); 1'); await g.eval('G.player.revives = Math.max(0, G.player.revives - 1); 1');
    await sleep(2500);
    const rh = await h.eval('G.player.revives'), rg = await g.eval('G.player.revives');
    await g.eval('window.__old = 1'); await reload(h);
    await g.until(`/接続が切れた/.test(${back})`, 8000).catch(() => {});
    check(/接続が切れた/.test(await g.eval(back).catch(() => '')), 'the host\'s page goes: the guest waits for it');
    await fresh(h);
    await h.until(`/仲間を待っている|全員そろった/.test(${back}) || (${inRun})`, 60000);
    const ga = await h.eval(back);
    check(/Gst/.test(ga) && /エリア 2/.test(ga) && /今すぐ再開|待たずに再開/.test(ga), 'the host, back: the others are waited for, by name ' + ga.slice(0, 110));
    await shot(h, 'resume_3_gather.png');
    await h.until(inRun, 120000); await fresh(g); await g.until(inRun, 120000);
    await god(h); await god(g); await sleep(1000);
    const h3 = await J(h, me), g3 = await J(g, me);
    check(h3.area === 2 && g3.area === 2 && g3.fp && h3.seed === h0.seed && h3.rid === h0.rid && g3.rid === h0.rid && h3.n === 2 && g3.n === 2, 'everyone goes on together: the same run, area 2, the same world ' + JSON.stringify([h3, g3]));
    check(h3.coins === 210 && g3.coins === 432 && g3.iron === 1 && g3.cls === 'heavy', 'each with what it carried');
    check(h3.rev === rh && g3.rev === rg, `the lanterns burnt since the entrance stay burnt (${h3.rev} / ${rh}, ${g3.rev} / ${rg})`);
    check(!(await h.eval(back)) || /クリック/.test(await h.eval(back)), 'nothing of the waiting is left over the game');

    // ---- the host leaves on purpose ----
    await h.eval('window.__old = 1; G.Coop.quit(); 1');
    await g.until(`/ホストがランを抜けた/.test(${back})`, 10000).catch(() => {});
    const q1 = await g.eval(back);
    check(/ホストがランを抜けた/.test(q1) && /降下口へ戻る/.test(q1) && !/一人で/.test(q1), 'the host leaves: the guest is told so, with nothing to wait for: ' + q1.slice(0, 90));
    await fresh(h); await sleep(500);
    check(await h.eval('!!G.game.loadRun(1) && !G.Coop._gather'), 'the record stays; a host that left on purpose does not gather anyone');

    // ---- another day: everyone in the host's hall, all records taken ----
    await h.eval(`G.game.debug = true; window.__old = 1; location.href = ${JSON.stringify(url('Host', true))}; 1`); await fresh(h);
    await h.until("G.Coop.role === 'host' && G.Lobby.active", 90000); await h.booted();
    await g.eval(`G.game.debug = true; window.__old = 1; location.href = ${JSON.stringify(url('Gst'))}; 1`); await fresh(g);
    await g.until('G.Coop._inRoom && G.Coop.players.size === 2 && G.Lobby.active', 90000); await g.booted();
    await h.eval('G.game.debug = true; for (const i of [2, 3]) localStorage.setItem(G.game.runKey(i), localStorage.getItem(G.game.runKey(1))); 1');
    await g.eval('G.game.debug = true; 1');
    await h.eval('G.Lobby.hooks.descend(); 1');
    await sleep(700);
    const full = await J(h, "return { t: (document.querySelector('#screens') || {}).textContent.replace(/\\s+/g, ' ').slice(0, 160), live: G.Coop.live };");
    check(/記録が満杯/.test(full.t) && /Gst/.test(full.t) && !full.live, 'all three records taken: which gives way is asked, with who is in each ' + full.t);
    await shot(h, 'resume_4_slots.png');
    await h.eval(`${play}; G.Coop.send({ t: 'sl', on: 0 }); G.Lobby.resetLift(); 1`);
    await h.eval('G.Lobby.hooks.resume(1, () => {}); 1'); await sleep(300);
    const ask = await h.eval("(document.querySelector('#screens') || {}).textContent.replace(/\\s+/g, ' ')");
    check(/全員で続きから/.test(ask) && /エリア 2/.test(ask) && !/不在/.test(ask) && !/初期装備/.test(ask), 'the record picked at the stele: asked, everyone of it is here: ' + ask.slice(0, 120));
    await shot(h, 'resume_5_ask.png');
    await h.eval("{ const c = document.querySelector('#screens .choice'); c.click(); if (c.classList.contains('on')) c.click(); } 1");
    await h.until(inRun, 120000); await g.until(inRun, 120000); await god(h); await god(g); await sleep(1000);
    const h4 = await J(h, me), g4 = await J(g, me);
    check(h4.area === 2 && g4.area === 2 && g4.fp && h4.rid === h0.rid && g4.rid === h0.rid && h4.coins === 210 && g4.coins === 432 && g4.iron === 1 && g4.cls === 'heavy' && h4.n === 2, 'taken up from the hall together, each with what it had ' + JSON.stringify([h4, g4]));
    check(await h.eval('G.game.slot') === 1, 'and goes on in the same record');

    // ---- one run paid once ----
    const paid = await J(g, `const R = G.game.run, M = G.Meta, out = [], a0 = G.game.area, one = (a) => { G.game.area = a; R.metaPaid = undefined; delete R.metaPaid; const b = M.got(); M.award({ end: 'quit', shown: true }); return M.got() - b; };
      const x = one(9), y = one(9), z = one(17); const R2 = R.rid; R.rid = 'other.g'; const w = one(17); R.rid = R2; G.game.area = a0; return { x, y, z, w };`);
    check(paid.x > 0 && paid.y === 0 && paid.z > 0 && paid.x + paid.z === paid.w, 'the 功績 of a run left and come back to: only what it is worth more (' + JSON.stringify(paid) + ')');

    // ---- hurt, and long in the area; the line cut; back, and the area cleared: nothing for a quick or an unhurt clear ----
    const AR = 'return { t: Math.round(G.game.time - G.game.areaStartT), dmg: G.game.areaDamage, area: G.game.area, kind: (G.game.objective || {}).kind, clear: !!G.game.areaCleared };';
    // (what waits besides - 命綱, the skills, the grapple -, each written as the time of the run it is over at: away or not, that stays)
    const ENDS = "const P = G.player, t = G.game.run.playT; return { line: +(t + 40 - (G.game.time - ((P.buffState.d_lifeline || {}).last ?? -99))).toFixed(1), sk: P.skills.filter(Boolean).map((s) => +(t + s.cd).toFixed(1)), gr: +(t + P.grappleCd).toFixed(1), t: +t.toFixed(1) };";
    await h.eval('G.game.areaStartT -= 600; 1'); await g.eval('G.game.areaDamage = 12; 1');
    await g.eval("{ const P = G.player; if (!P.buffs.get('d_lifeline')) P.addBuff('d_lifeline'); (P.buffState.d_lifeline = P.buffState.d_lifeline || {}).last = G.game.time + 50; for (const s of P.skills) if (s) { s.cd = 90; if (s.maxCharges) s.charges = s.maxCharges - 1; } P.grappleCd = 80; } 1");
    await sleep(900); const w0 = await J(g, ENDS);
    const sv = await J(h, "return Object.values(G.Coop.saved).filter((s) => s.name === 'Gst').map((s) => s.d.ad);");
    await g.eval('window.__old = 1; G.Coop.net.onleave(0); 1'); await fresh(g);
    // (the moment it is handed back what it had: from there on its own game counts the waits, and that one stands still while the page makes the area's shaders - the run's time, the host's, does not)
    await g.until('window.G && G.Coop && G.Coop.takeMine', 90000); await g.eval("{ const K = G.Coop, t0 = K.takeMine; K.takeMine = function () { const r = t0.apply(this, arguments); window.__at = [G.game.run.playT, G.game.time]; return r; }; } 1");
    await g.until(inRun, 90000); await god(g); await sleep(3000);
    const a1 = await J(h, AR), a2 = await J(g, AR);
    check(a1.kind === 'exterminate' && !a1.clear && a2.area === a1.area && a2.dmg >= 12 && Math.abs(a2.t - a1.t) <= 3 && a2.t > 600, 'hurt and cut off, back: as long in the area as the host, and hurt still ' + JSON.stringify([a1, a2, sv]));
    const w1 = await J(g, ENDS), still = await g.eval('window.__at ? Math.max(0, (G.game.run.playT - __at[0]) - (G.game.time - __at[1])) : 0'), near = (a, b) => Math.abs(b - still - a) < 3;
    check(w1.t > w0.t && near(w0.line, w1.line) && near(w0.gr, w1.gr) && w0.sk.length === w1.sk.length && w0.sk.every((v, i) => near(v, w1.sk[i])), 'and what waited is over when it would have been, had it stayed (its page stood still for ' + (+still).toFixed(1) + ' s) ' + JSON.stringify([w0, w1]));
    for (const p of [h, g]) await p.eval("window.__lab = []; { const c = G.combat.coins; G.combat.coins = function (v, at, l) { window.__lab.push(l || ''); return c.apply(this, arguments); }; } 1");
    await h.eval('G.game.clearArea(); 1'); await g.until('G.game.areaCleared', 15000); await sleep(2500);
    const lab = await J(g, 'return window.__lab.filter(Boolean);');
    check(lab.includes('エリアクリア') && !lab.includes('速攻') && !lab.includes('無傷'), 'the area cleared: paid for the clear, not for a quick or an unhurt one ' + JSON.stringify(lab));
    const E = (p) => p.errs.filter((t) => !/peerjs|cdn\.jsdelivr|favicon/i.test(t));
    check(!E(h).length && !E(g).length, 'no errors ' + E(h).concat(E(g)).slice(0, 4).join(' | ').slice(0, 600));
  } catch (e) {
    console.error(e); fails.push(String(e.message || e));
    for (const [n, p] of [['host', h], ['guest', g]]) if (p) { try { console.log(n, await p.eval(`JSON.stringify({ live: G.Coop.live, role: G.Coop.role, room: G.Coop._inRoom, st: G.game.state, area: G.game.area, back: ${back}, cut: G.Coop._cut && { over: G.Coop._cut.over, note: G.Coop._cut.note }, late: G.Coop.lateInfo, fp: String(G.Coop.fpOk), warm: !!G.game._warming, trans: !!G.game.transitioning, waits: !!G.Coop.late, load: (document.getElementById('ld-text') || {}).textContent, done: !!(document.getElementById('loading') || { classList: { contains: () => 1 } }).classList.contains('done'), lobby: !!(G.game.run && G.game.run.lobby), sta: CoopNet.station, url: location.search })`)); console.log(n, p.errs.slice(0, 4).join(' | ').slice(0, 700)); } catch (x) { console.log(n, x.message); } }
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nRESUME TEST FAILED (${fails.length})` : '\nRESUME TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
