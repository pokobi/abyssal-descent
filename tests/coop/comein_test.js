'use strict';
// Coming into each other's halls, at awkward moments: two friends who ask for each other's hall at the same instant end up in one (the one of
// the smaller code its host); one who came back has the colour it had, never the host's; a line that opened as the run began is not taken
// along (its page is told of the run under way when it speaks); a friend who comes in as the lift leaves with the host alone waits outside
// the run; asked first and nobody answers for 30 s: said as no answer, not as refused; the host closing its page over the clear screen
// leaves that screen up, and its button leads to one's own hall.
// Players of their own in one browser (?fid=), on the local test line (cdp.js). Sound off.
//   COOP_PORT=n node tests/coop/comein_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8913, ORIGIN = `http://127.0.0.1:${PORT}`;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const AL = 'BCDEFGHJKMNPQRSTUVWXYZ23456789', rc = (a) => a + Array.from({ length: 7 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
const PREP = `try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {}
  G.game.debug = true; G.Warm = null; G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {};
  window.play = () => { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } return 1; }; 1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const pages = [];
  const A = rc('2'), Z = rc('Z'); // (A the smaller code, Z the larger)
  const up = (fid) => `window.G && G.Coop && G.Lobby && G.Lobby.active && CoopNet.station.state === 'up' && CoopNet.station.id === '${fid}'`;
  const open = async (fid) => { const p = await ch.page(`${ORIGIN}/index.html?hall=1&pc=1&fid=${fid}`); pages.push(p); await p.until(up(fid), 150000); await p.booted(); await p.eval(PREP); return p; };
  try {
    const seed = await ch.page(ORIGIN + '/css/style.css');
    await seed.until("document.readyState === 'complete'", 20000);
    await seed.eval(`(() => { localStorage.setItem('abyss_coop_name@${A}', 'アオ'); localStorage.setItem('abyss_coop_name@${Z}', 'ゼン');
      const f = (me, o, n) => localStorage.setItem('abyss_friends_v1@' + me, JSON.stringify({ code: me, list: [{ c: o, n, st: 'ok', at: 1 }], pol: 'open', recent: [], block: [] }));
      f('${A}', '${Z}', 'ゼン'); f('${Z}', '${A}', 'アオ');
      for (const k of Object.keys(localStorage)) if (/^abyss_run_v1/.test(k)) localStorage.removeItem(k); return 1; })()`);
    await seed.close();
    const a = await open(A), z = await open(Z);
    // ---- both at once ----
    await Promise.all([a.eval(`G.Coop.Friends.join('${Z}'); 1`), z.eval(`G.Coop.Friends.join('${A}'); 1`)]);
    await Promise.all([a, z].map((p) => p.until('G.Coop._inRoom && G.Coop.players.size === 2', 30000).catch(() => {})));
    const ra = await J(a, "return { role: G.Coop.role, n: G.Coop.players.size, hall: G.Lobby.active, err: (document.getElementById('cl-err') || {}).textContent || '' };");
    const rz = await J(z, "return { role: G.Coop.role, n: G.Coop.players.size, hall: G.Lobby.active, err: (document.getElementById('cl-err') || {}).textContent || '' };");
    check(ra.role === 'host' && rz.role === 'guest' && ra.n === 2 && rz.n === 2 && ra.hall && rz.hall, `each asked for the other's hall at once: together in one, the smaller code its host (${JSON.stringify([ra, rz])})`);
    // ---- the colours ----
    const id1 = await z.eval('G.Coop.id');
    const col = async () => [await a.eval(`G.Coop.colOf(${await z.eval('G.Coop.id')})`), await z.eval('G.Coop.colOf(G.Coop.id)'), await a.eval('G.Coop.colOf(0)')];
    const c1 = await col();
    await z.eval("window.__old = 1; G.Coop.quit(); 1"); await z.until(`!window.__old && ${up(Z)}`, 120000); await z.booted(); await z.eval(PREP);
    await a.until('G.Coop.players.size === 1', 15000).catch(() => {});
    // (as after three others had come and gone: the number of its line is that of the host's colour)
    await a.eval('(() => { const h = CoopNet._host; for (let i = 0; i < 2; i++) h.take({ id: "", send() {}, close() {}, open: true }, {}); for (const id of [...G.Coop.players.keys()]) if (id) G.Coop.drop(id); return 1; })()');
    await z.eval(`G.Coop.Friends.join('${A}'); 1`); await z.until('G.Coop._inRoom && G.Coop.players.size === 2', 30000).catch(() => {});
    const c2 = await col(), id2 = await z.eval('G.Coop.id');
    check(id2 === 4 && id1 === 1 && c1[0] === c2[0] && c1[0] === c1[1] && c2[0] === c2[1] && c2[0] !== c2[2], `one who comes back (line ${id1}, then ${id2}) keeps its colour on both pages, not the host's (${JSON.stringify([c1, c2])})`);
    // ---- a line just opened as the run begins ----
    await a.eval("play(); window.__n = 0; (() => { const h = CoopNet._host; window.__got = []; window.__l = { id: 'NEWCOMER', open: true, send(m) { __got.push(m.t); if (m.t === 'room') window.__room = m; }, close() {} }; h.take(__l, {}); })(); 1");
    await a.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await z.until('G.Coop.live && G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 90000);
    const e0 = await J(a, "return { got: __got.slice(), n: G.Coop.players.size };");
    await a.eval(`__l.ondata({ t: 'hi', v: G.Coop.ver(), name: 'シン', pid: 'x1', c: 'NEWCOMER' }); 1`); await sleep(400);
    const e1 = await J(a, "return { got: __got.slice(), live: window.__room && __room.live, n: G.Coop.players.size, pend: G.Coop.pend.size };");
    check(!e0.got.includes('go') && !e0.got.includes('area') && e0.n === 2 && e1.live === 1 && e1.pend === 1 && e1.n === 2, `a line that opened as the run began is not in it, and is told of the run under way when it speaks (${JSON.stringify([e0, e1])})`);
    await a.eval('__l.onclose && __l.onclose(); 1');
    // ---- won, and the host closes its page ----
    await Promise.all([a.running(null, 120000), z.running(null, 120000)]);
    await a.eval("G.game.victory(); 1"); await z.until("!!document.getElementById('v-title')", 20000).catch(() => {});
    pages.splice(pages.indexOf(a), 1); await a.close(); await sleep(2500);
    const v = await J(z, "const b = document.getElementById('coop-back'); return { title: !!document.getElementById('v-title'), back: !!b && b.style.display !== 'none' && b.textContent.length > 0, live: G.Coop.live };");
    check(v.title && !v.back && !v.live, `the host gone over the clear screen: the screen stays, nothing over it (${JSON.stringify(v)})`);
    await z.eval("window.__old = 1; document.getElementById('v-title').click(); 1");
    await z.until(`!window.__old && ${up(Z)}`, 120000).catch(() => {}); await z.booted(); await z.eval(PREP);
    check(await z.eval("G.Lobby.active && !G.Coop.net && !G.Coop.live"), 'its button: into a hall of its own');
    // ---- the lift leaving with the host alone, a friend coming in just then ----
    const a2 = await open(A); await sleep(1500);
    await z.eval(`G.Coop.Friends.join('${A}'); 1`); await a2.eval('play(); G.Lobby.descend(); 1');
    await a2.until('G.game.run && !G.game.run.lobby && !G.Lobby.active', 60000); await sleep(2600);
    const s = await J(a2, 'return { live: G.Coop.live, n: G.Coop.players.size, pend: G.Coop.pend.size };'), sz = await J(z, 'return { in: G.Coop._inRoom, late: !!G.Coop.lateInfo, live: G.Coop.live, hall: G.Lobby.active };');
    check(!s.live && s.n === 1 && s.pend === 1 && sz.in && sz.late && sz.hall, `the lift gone with the host alone: the friend waits outside the run, told of it (${JSON.stringify([s, sz])})`);
    // ---- asked first, no answer ----
    const no = await a2.eval(`(async () => { const F = G.Coop.Friends, st = window.setTimeout; F.setPolicy('ask');
      window.setTimeout = (f, ms, ...x) => st(f, ms >= 29000 && ms <= 31000 ? 600 : ms, ...x);
      try { const r = await F.admit({ n: 'ゼン' }, { id: '${Z}' }, false); return JSON.stringify([r, G.Coop.whyText(r.no)]); } finally { window.setTimeout = st; } })()`);
    console.log('      asked first, unanswered:', no);
    check(/"no":"time"/.test(no) && !/断られた/.test(no), 'asked first and nobody answered: 相手から応答がない, not 断られた');
    const errs = pages.flatMap((p) => p.errs || []); check(!errs.length, 'no errors ' + JSON.stringify(errs.slice(0, 4)).slice(0, 500));
  } catch (e) { console.error(e); fails.push('threw: ' + e.message); }
  console.log(fails.length ? `COME IN TEST FAILED (${fails.length})` : 'COME IN TEST PASSED');
  try { await ch.close(); } catch (e) { /* gone */ } srv.close();
  setTimeout(() => process.exit(fails.length ? 1 : 0), 300);
})();
