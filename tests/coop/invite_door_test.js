'use strict';
// The door shut (入れない) and a friend called over by the one who shut it (js/coop/friends.js letIn): that friend alone comes in, for two
// minutes from the last call; everyone else is turned away as before, one vouched for by a guest too. The call says so to both: 2分間 to the
// one who calls, and no 入れない設定 on the called one's notice. Over at once with any word on the door, with the run it was called to, with
// the friend taken off the list or not reached; an open door keeps nothing. Then for real, two pages: called, in by the notice.
// Players of their own in one browser (?fid=), on the local test line (cdp.js). Sound off.
//   COOP_PORT=n node tests/coop/invite_door_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8917, ORIGIN = `http://127.0.0.1:${PORT}`;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const AL = 'BCDEFGHJKMNPQRSTUVWXYZ23456789', rc = (a) => a + Array.from({ length: 7 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
// (adm: what a friend's knock is answered. at: f run as if that many ms later. call: a call answered by a line of the test's own - 'st' taken, 'x' not a friend there, '' not reached)
const PREP = `try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {}
  G.game.debug = true; G.Warm = null; G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {};
  window.play = () => { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } return 1; };
  window.note = (re) => [...document.querySelectorAll('#fr-notes .fr-n')].find((n) => re.test(n.textContent)) || null;
  window.card = (c) => { const e = document.querySelector('.fr-card[data-c="' + c + '"]'); return e ? e.textContent.replace(/\\s+/g, ' ') : ''; };
  window.err = () => (document.getElementById('cl-err') || {}).textContent || '';
  window.adm = (c, v) => { const r = G.Coop.Friends.admit({}, { id: c }, !!v); return r && r.then ? 'asks' : r.ok ? 'ok' : r.no; };
  window.at = (ms, f) => { const b = performance.now(); performance.now = () => b + ms; try { return f(); } finally { delete performance.now; } };
  window.call = (c, how) => { const N = CoopNet, real = N.connect; window.__sent = null;
    N.connect = () => { const l = { na: how === '', send(m) { window.__sent = m; if (how) setTimeout(() => l.ondata(how === 'x' ? { t: 'x' } : { t: 'st', n: 'ユキ', v: G.Coop.ver(), bt: G.Coop.bt(), s: { w: 'hall', d: 'normal', lv: 0, a: 0, n: 1, full: 0, pol: 'open' } }), 5); }, close() {} }; setTimeout(() => (how === '' ? l.onclose() : l.onopen()), 5); return l; };
    try { G.Coop.Friends.call(c); } finally { N.connect = real; } return 1; };
  window.__said = []; { const t = G.ui.toast; G.ui.toast = function (x) { __said.push(String(x)); return t.apply(this, arguments); }; const s = G.ui.toastSmall; if (s) G.ui.toastSmall = function (x) { __said.push(String(x)); return s.apply(this, arguments); }; } 1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), pages = [];
  const A = rc('2'), Z = rc('Z'), F1 = rc('H'), F2 = rc('J'), F3 = rc('K'), F4 = rc('M'), F5 = rc('N'), F6 = rc('P'), F7 = rc('Q'), OUT = rc('X');
  const up = (fid) => `window.G && G.Coop && G.Lobby && G.Lobby.active && CoopNet.station.state === 'up' && CoopNet.station.id === '${fid}'`;
  const open = async (fid) => { const p = await ch.page(`${ORIGIN}/index.html?hall=1&pc=1&fid=${fid}`); pages.push(p); await p.until(up(fid), 150000); await p.booted(); await p.eval(PREP); return p; };
  try {
    const seed = await ch.page(ORIGIN + '/css/style.css');
    await seed.until("document.readyState === 'complete'", 20000);
    await seed.eval(`(() => { localStorage.setItem('abyss_coop_name@${A}', 'アオ'); localStorage.setItem('abyss_coop_name@${Z}', 'ゼン');
      const f = (me, L, pol) => localStorage.setItem('abyss_friends_v1@' + me, JSON.stringify({ code: me, list: L.map(([c, n]) => ({ c, n, st: 'ok', at: 1 })), pol, recent: [], block: [] }));
      f('${A}', [['${Z}', 'ゼン'], ...${JSON.stringify([F1, F2, F3, F4, F5, F6, F7])}.map((c) => [c, 'ユキ'])], 'closed'); f('${Z}', [['${A}', 'アオ']], 'open');
      for (const k of Object.keys(localStorage)) if (/^abyss_run_v1/.test(k)) localStorage.removeItem(k); return 1; })()`);
    await seed.close();
    const a = await open(A), adm = (c, v) => a.eval(`adm('${c}', ${!!v})`), later = (ms, c) => a.eval(`at(${ms}, () => adm('${c}'))`);
    const call = async (c, how) => { await a.eval(`call('${c}', '${how}')`); await sleep(120); };

    // ---- the one called, nobody else ----
    check(await a.eval("G.Coop.Friends.policy() === 'closed'") && await adm(F1) === 'closed', 'the door shut: a friend is turned away');
    await call(F1, 'st');
    const said = await a.eval("__said.filter((x) => /招待した/.test(x)).join(' / ')");
    check(/2分間/.test(said), 'the one who calls is told of the two minutes: ' + said);
    check(await a.eval("__sent && __sent.t === 'call' && __sent.s.pol === 'open'"), 'the call says the door is open to the one called');
    const w = [await adm(F1), await adm(F2), await adm(OUT), await adm(OUT, true)];
    check(w.join() === 'ok,closed,nf,closed', `the one called comes in; another friend, a stranger, a friend of a guest do not (${w})`);
    // ---- two minutes, from the last call ----
    const t = [await later(118000, F1)]; await a.eval(`at(60000, () => call('${F1}', 'st'))`); await sleep(150);
    t.push(await later(170000, F1), await later(181000, F1), await adm(F1));
    check(t.join() === 'ok,ok,closed,closed', `for two minutes, from the last call: at 118 s, at 170 s once called again at 60 s, at 181 s, after (${t})`);
    // ---- over sooner ----
    await call(F2, 'st'); const p0 = await adm(F2); await a.eval("G.Coop.Friends.setPolicy('open'); G.Coop.Friends.setPolicy('closed'); 1");
    check(p0 === 'ok' && await adm(F2) === 'closed', 'any word on the door: over');
    await call(F3, 'x'); await call(F4, '');
    check(await adm(F3) === 'closed' && await adm(F4) === 'closed', 'one who took the caller off its list, one not reached: nothing kept');
    await a.eval("G.Coop.Friends.setPolicy('open'); 1"); await call(F5, 'st'); const s5 = await a.eval('__said[__said.length - 1]'); await a.eval("G.Coop.Friends.setPolicy('closed'); 1");
    check(await adm(F5) === 'closed' && !/2分間/.test(s5), 'called with the door open, shut since: not let in, and nothing said of two minutes: ' + s5);
    // ---- the run ----
    await call(F6, 'st'); await a.eval('play(); G.Lobby.descend(); 1');
    await a.until('G.game.run && !G.game.run.lobby && !G.Lobby.active', 90000); await a.running(null, 90000);
    const r = [await adm(F6)]; await call(F7, 'st'); r.push(await adm(F7));
    await a.eval('G.game.debug = true; G.game.recordRun(); 1'); r.push(await adm(F6), await adm(F7));
    check(r.join() === 'ok,ok,closed,closed', `called from the hall, still good in the run begun since; both over with the run (${r})`);

    // ---- for real ----
    pages.splice(pages.indexOf(a), 1); await a.close(); await sleep(1500);
    const a2 = await open(A), z = await open(Z);
    await z.eval("G.Lobby.open('bell'); 1"); await z.until(`/入れない設定/.test(card('${A}'))`, 30000).catch(() => {});
    check(/入れない設定/.test(await z.eval(`card('${A}')`)) && !(await z.eval(`!!document.querySelector('.fr-card[data-c="${A}"] [data-go]')`)), 'Z\'s list: A\'s door shut, no 参加する ' + await z.eval(`card('${A}')`));
    await a2.eval(`G.Coop.Friends.call('${Z}'); 1`);
    await z.until('!!note(/から招待/)', 15000).catch(() => {});
    const nt = await z.eval("(note(/から招待/) || {}).textContent || ''");
    check(/アオ から招待/.test(nt) && !/入れない/.test(nt), 'the notice there: ' + nt);
    check(await z.eval(`!!document.querySelector('.fr-card[data-c="${A}"] [data-go]')`), 'and 参加する on A\'s card, for a notice let go by');
    await z.eval('G.Coop.Friends.close(); play()');
    await z.eval("note(/から招待/).querySelector('[data-i=\"0\"]').click(); 1");
    await z.until('G.Coop._inRoom && G.Coop.players.size === 2', 60000).catch(() => {});
    check(await z.eval(`G.Coop._inRoom && G.Coop.code === '${A}'`) && await a2.eval("G.Coop.role === 'host' && G.Coop.players.size === 2 && G.Coop.Friends.policy() === 'closed'"), `in by the notice, the door as it was (${await z.eval('err()')})`);
    check(await a2.eval(`adm('${F1}')`) === 'closed', 'another friend, meanwhile: turned away');
    const errs = pages.flatMap((p) => p.errs || []); check(!errs.length, 'no errors ' + JSON.stringify(errs.slice(0, 4)).slice(0, 500));
  } catch (e) { console.error(e); fails.push('threw: ' + e.message); }
  console.log(fails.length ? `INVITE DOOR TEST FAILED (${fails.length})` : 'INVITE DOOR TEST PASSED');
  try { await ch.close(); } catch (e) { /* gone */ } srv.close();
  setTimeout(() => process.exit(fails.length ? 1 : 0), 300);
})();
