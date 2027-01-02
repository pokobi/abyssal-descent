'use strict';
// Whole runs, played from the hall of descent to the clear screen and back into the hall, then the next one: what tests/coop/run_test.js
// (two or three players) and tests/run_solo_test.js (one alone) run. The players are tests/coop/runbot.js: they walk, wait at the doors,
// press the keys and the cards; only the foes' health is taken at a set pace. Looked at every second: nothing coming on for STILL s of
// the game's time (no area, no door, no step nearer to the goal, no foe weaker) is a run that is stuck - its state and a picture are kept.
//   const { run } = require('./fullrun'); await run({ n, legs, speed, real, tag, out })
//   a leg: { diff: 'extra', lv: 1, name, jumps: [[8, 14]], seed, last: [boss ids], opt: {...}, on: [{ when(s), do(ctx), name }] }
//     jumps: [a, b, kind]: coming into area a, the run goes on in area b instead (the areas between are left out). Everything else is walked
const fs = require('fs'), path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const J = JSON.stringify;
// (a save that has cleared everything: every difficulty open, no guide; the pointer's lock granted as a browser on a desk grants it - a
// headless page never gets it, and the game would stand paused)
const INIT = `(() => { try { const k = 'abyssal_descent_save_v1', d = JSON.parse(localStorage.getItem(k) || '{}'); d.records = d.records || {}; if (!d.records.clears) { d.records.runs = 5; d.records.clears = { easy: 1, normal: 1, hard: 1 }; for (let i = 1; i <= 11; i++) d.records.clears['extra' + i] = 1; d.settings = Object.assign(d.settings || {}, { volume: 0${process.env.RUN_CLS ? `, lastClass: '${process.env.RUN_CLS}'` : ''} }); localStorage.setItem(k, JSON.stringify(d)); } } catch (e) {}
  let el = null; const tell = () => setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')), 15);
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => el, configurable: true });
  Element.prototype.requestPointerLock = function () { el = this; tell(); return Promise.resolve(); };
  Document.prototype.exitPointerLock = function () { if (el) { el = null; tell(); } };
  window.__lockOff = () => { el = null; tell(); }; })();`;
exports.INIT = INIT;
// 'easy,extra1@20#5' -> legs
exports.runs = (list, max) => list.split(',').map((x) => { const m = /^(easy|normal|hard|extra)(\d*)(?:@(\d+))?(?:#(\d+))?$/.exec(x); if (!m) throw new Error('what run is ' + x); return { name: x, diff: m[1], lv: +m[2] || (m[1] === 'extra' ? 1 : 0), from: +m[3] || 0, seed: m[4] ? +m[4] : undefined, max }; });
exports.run = async function (o) {
  const N = o.n || 1, SPEED = o.speed || Math.max(1, +process.env.TEST_SPEED || 3), PORT = o.port || +process.env.COOP_PORT || 9501, STILL = o.still || 60;
  const out = o.out || process.env.FULLRUN_OUT || path.join(ROOT, '..', 'fullrun', 'out'); const tag = o.tag || 'run';
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const res = []; let bad = 0;
  const T0 = Date.now(), log = (x) => console.log(`${String(Math.round((Date.now() - T0) / 1000)).padStart(5)}s ` + x);
  const fail = (L, x) => { bad++; L.bad.push(x); log('FAIL ' + x); };
  const pages = []; let room = 'F' + Math.random().toString(36).slice(2, 6).toUpperCase(); const q = '&local=1&lat=40&jit=20';
  const bot = fs.readFileSync(path.join(__dirname, 'runbot.js'), 'utf8');
  // the page again as the browser's reload button does it: the address without the test's room, as a player's has none
  let asked = 0, self = null; // (asked: this leg has had a page loaded again or closed by the test; self: told of one that went without that)
  const reload = async (i) => {
    asked = 1; const pg = pages[i]; pg.arm = 0;
    await pg.eval("window.onbeforeunload = null; G.game.debug = true; window.__old = 1; if (!/host=1/.test(location.search)) history.replaceState(null, '', location.pathname + location.search.replace(/room=[^&]*&?/, '')); setTimeout(() => location.reload(), 30); 1");
    await sleep(600);
  };
  // gone for good: the tab closed
  const leave = async (i) => { asked = 1; const pg = pages[i]; pages[i] = null; try { await pg.eval("window.onbeforeunload = null; G.game.debug = true; setTimeout(() => { location.href = 'about:blank'; }, 30); 1"); } catch (e) { /* gone already */ } };
  // the pages that have come up again and stand in the run (or in the hall), the bot put back into them. false: one is still on its way
  const rearm = async () => {
    let ok = true;
    for (const pg of pages) {
      if (!pg) continue;
      // (cut off for good - the run is over, the host does not come back: the one button there is, as anyone would press it)
      try { const x = await pg.eval("(() => { const c = window.G && G.Coop && G.Coop._cut, b = c && c.over && document.querySelector('#coop-back [data-bk=hall]'); if (!b) return ''; const t = document.getElementById('coop-back').textContent.replace(/\\s+/g, ' ').trim(); b.click(); return t; })()"); if (x) log(`  p${pg.i} back to the hall from: ${x}`); } catch (e) { /* between two loads */ }
      let v = 0; try { v = await pg.eval("window.__old ? 0 : window.__rb && !(G.Coop && G.Coop._cut) && !(G.Coop && G.Coop._gather) ? 1 : window.G && G.game && G.game.run && !G.game._warming && document.getElementById('loading').classList.contains('done') && !(G.Coop && (G.Coop._cut || G.Coop._gather)) && G.player.weapons ? 2 : 0"); } catch (e) { v = 0; }
      if (v === 2) { await arm(pg, pg.i); if (pg.opt) await pg.eval(`Object.assign(__rb.opt, ${J(pg.opt)}); 1`); const why = await pg.eval("(() => { const x = sessionStorage.__why || ''; sessionStorage.__why = ''; return x; })()"); log(`  p${pg.i} is back${why ? ':' + why : ''}`); if (!asked && self) self(`player ${pg.i}'s page loaded itself again:${why || ' no word why'}`); v = 1; }
      if (!v) ok = false;
    }
    return ok;
  };
  // (why a page went of itself, kept over its going: how long it had had no word from the host as it let go of the line, or what it was at)
  const WHY = "(() => { if (window.__whyOn) return 1; window.__whyOn = 1; const K = G.Coop, put = (x) => { try { sessionStorage.__why = ((sessionStorage.__why || '') + ' / ' + x).slice(-900); } catch (e) { return; } }, h = () => { const q = K && K.players && K.players.get(0); return q && K.role === 'guest' ? ', the host unheard for ' + Math.round((performance.now() - q.seen) / 100) / 10 + ' s' : ''; }; if (K && K.cut) { const c = K.cut; K.cut = function (o) { if (!K._cut) put('the line let go' + h() + ' ' + (new Error().stack || '').split('\\n').slice(2, 5).map((l) => l.trim().replace(/http[^ ]*\\//, '')).join(' < ')); return c.apply(this, arguments); }; } addEventListener('pagehide', () => { if (!window.__old) put('gone at area ' + G.game.area + ' ' + G.game.stage + ' ' + G.game.state + h()); }); return 1; })()";
  const arm = async (pg, i) => {
    await pg.eval(WHY);
    await pg.eval(`(0, eval)(${J(bot)}); G.game.dev = { god: true, speed: ${SPEED} }; 1`);
    if (!o.real) await pg.eval('window.__r0 = window.__r0 || G.renderer.render; G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1');
    await pg.eval(`__rb.start({ id: ${i}, lift: false })`);
  };
  const url = (i) => N === 1 ? `http://127.0.0.1:${PORT}/index.html?hall=1&pc=1` : `http://127.0.0.1:${PORT}/coop.html?room=${room}${i ? '' : '&host=1'}&name=${i ? 'Guest' + i : 'Host'}${q}&pc=1`;
  const openPage = async (i) => {
    const pg = await ch.page(url(i), INIT); pg.i = i;
    if (N === 1) { await pg.until('window.G && G.Lobby && G.Lobby.active && G.game.stage === "lobby"', 150000); await pg.booted(); }
    else {
      await pg.booted(); const inn = i ? 'window.G && G.Coop && G.Coop.id > 0' : 'window.G && G.Coop && G.Coop.role === "host"';
      // (no answer the first time: told with what stands on the host's page, and once more, as the button there does)
      for (let k = 0; ; k++) try { await pg.until(inn, 60000); break; } catch (e) {
        log(`  player ${i} is not in: ${e.message.slice(0, 200)}; the host: ` + (i && pages[0] ? await pages[0].eval("JSON.stringify([location.search, G.Coop.role, G.Coop.code, G.Coop.players && G.Coop.players.size, G.game.state, document.body.innerText.replace(/\\s+/g, ' ').slice(0, 200)])").catch((x) => x.message) : '-'));
        if (k > 1) throw e; await pg.eval("window.onbeforeunload = null; G.game.debug = true; window.__old = 1; setTimeout(() => location.reload(), 30); 1"); await sleep(1500); await pg.until('!window.__old', 60000); await pg.booted();
      }
    }
    // (a host may keep the code of the room it had before: the guests go to the one it says)
    if (N > 1 && !i) { room = await pg.eval('G.Coop.code || ""') || room; ctx.room = room; }
    pages[i] = pg; return pg;
  };
  const snap = async (pg) => JSON.parse(await pg.eval('JSON.stringify(__rb.snap())'));
  const all = async (f) => { const r = []; for (const pg of pages) if (pg) r.push(await f(pg)); return r; };
  const opt = async (i, o2) => { const pg = pages[i]; if (!pg) return; pg.opt = Object.assign(pg.opt || {}, o2); await pg.eval(`window.__rb && Object.assign(__rb.opt, ${J(o2)}); 1`); }; // (a page on its way up again takes them as it is back: rearm)
  const shot = async (pg, name) => { try { fs.mkdirSync(out, { recursive: true }); await pg.eval('if (window.__r0) { G.renderer.render = window.__r0; } 1'); await sleep(400); await pg.shot(path.join(out, name + '.png')); if (!o.real) await pg.eval('G.renderer.render = () => {}; 1'); } catch (e) { log('no picture: ' + e.message); } };
  const logs = async () => { for (const pg of pages) if (pg) { try { const a = JSON.parse(await pg.eval('JSON.stringify(__rb.log.splice(0))')); for (const x of a) log(`  p${pg.i} ${x}`); } catch (e) { /* a page between two loads */ } } };
  const ctx = { pages, log, sleep, snap, all, openPage, arm, room, PORT, shot, SPEED, launch: ch, N, reload, leave, opt };
  try {
    for (let i = 0; i < N; i++) { await openPage(i); await arm(pages[i], i); }
    // (one leg broken off does not take the rest with it: the next on new pages, in a room of its own)
    // (and with nothing of the run broken off: gone in the midst of it, the host's new page called the rest together again and took that run up,
    // and the leg to come was begun on top of it - by the host alone, the guest outside in its hall: back.js writeMark, gather)
    const fresh = async () => { if (pages[0]) try { await pages[0].eval('(() => { const g = G.game, K = G.Coop; if (K) K._leaving = 1; g.clearRun(); g.slot = 0; return 1; })()'); } catch (e) { /* a page that is gone */ } for (let i = 0; i < N; i++) if (pages[i]) await leave(i); room = 'F' + Math.random().toString(36).slice(2, 6).toUpperCase(); ctx.room = room; ctx.off = 0; await sleep(1500); };
    // (the next leg to go on with after one that failed: one that was to go on from it begins on its own, if it has an area to begin at)
    const more = (li) => { const n = o.legs[li + 1]; if (n && n.cont && n.from) n.cont = false; return !!n && !n.cont; };
    for (let li = 0; li < o.legs.length; li++) {
      const L = Object.assign({ diff: 'normal', lv: 0, jumps: [], on: [] }, o.legs[li]), R = { name: L.name || `${L.diff}${L.lv || ''}`, bad: [], areas: [], near: {}, us: [], gates: 0, t: Date.now() }; res.push(R); R.bad = []; L.bad = R.bad; asked = 0; self = (x) => fail(R, x);
      try {
      log(`==== leg ${li + 1}/${o.legs.length} ${R.name}: ${L.diff}${L.lv || ''}, ${N} player(s)`);
      for (let i = 0; i < N; i++) if (!pages[i]) { await openPage(i); await arm(pages[i], i); }
      const h = pages[0]; for (const p of pages) if (p) p.opt = null; await all((p) => p.eval(`__rb.assist = 0; if (window.G && G.Unstuck) G.Unstuck.done.length = 0; Object.assign(__rb.opt, ${J(Object.assign({ prefs: [], use: 1, chests: 2, gate: -1, hold: false, ownGate: false, noTome: false, idle: false, noRift: false, stayEnd: false, holdHall: false, freeze: '', skipAt: null, foe: 2.2, boss: 40 }, L.opt || {}))}); 1`));
      // (cont: played on from where the leg before left it. pre: said on every page before the area is entered. until: far enough, not to the end)
      const inHall = !L.cont && (N === 1 || (await snap(h)).lobby);
      if (inHall) {
        // the depth at the stele, by its own buttons; then onto the lift
        await h.eval('__rb.stop()'); await h.eval(`if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } G.Lobby.open('stele'); 1`); await sleep(500);
        await h.eval(`document.querySelector('#screens ${L.diff === 'extra' ? `[data-lv="${L.lv}"]` : `[data-d=${L.diff}]`}').click(); 1`); await sleep(350);
        await h.eval(`document.querySelector('#ls-close').click(); 1`); await sleep(300); await h.eval('__rb.start()');
        const d = await h.eval('G.Run.cur.id + (G.Run.cur.lv || "")'); if (d !== L.diff + (L.lv || '')) fail(R, 'the stele: ' + d + ' chosen instead of ' + L.diff + L.lv);
        await all((p) => p.eval('__rb.opt.lift = true; 1'));
      } else if (!L.cont) await h.eval(`G.Coop.diff = { id: '${L.diff}', lv: ${L.lv || 0} }; G.Coop.begin(); 1`);
      const down = (ms) => Promise.all(pages.filter(Boolean).map((p) => p.until('!!G.game.run && !G.game.run.lobby && G.game.area === 1 && G.game.stage === "combat" && !(G.Lobby && G.Lobby.active)', ms)));
      if (!L.cont) try {
        try { await down(45000); } catch (e) {
          // (not aboard, one of them: where each of them stands and what is in its way - told, and a failure -, and down they go without the lift)
          fail(R, 'the lift did not go down'); await logs();
          for (const p of pages) if (p) { log(`     p${p.i} ` + await p.eval(`(() => { const P = G.player, l = G.Lobby.LAYOUT.lift, o = G.Lobby.toWorld(l.x, 0, l.z), r = (v) => Math.round(v * 100) / 100, f = P.forward(); return JSON.stringify({ pos: [P.pos.x, P.pos.y, P.pos.z].map(r), lift: [o.x, o.z].map(r), vel: [P.vel.x, P.vel.z].map(r), yaw: r(P.yaw), st: G.game.state, on: G.Lobby.liftState(), room: G.Coop && G.Coop.players ? { id: G.Coop.id, rdy: G.Coop.rdy, inn: !!G.Coop._inRoom, hall: !!G.Coop.hall, late: G.Coop.lateInfo || 0, live: !!G.Coop.live, of: [...G.Coop.players.values()].map((q) => [q.id, q.rdy ? 1 : 0, q.first === undefined ? 'unheard' : 1, q.inHall ? 1 : 0, q.cls || '']), pend: [...(G.Coop.pend || new Map()).keys()] } : 0, ui: document.body.innerText.replace(/\s+/g, ' ').slice(-200), keys: Object.keys(G.input.keys).filter((k) => G.input.keys[k]), rb: [__rb.on, __rb.goal, r(__rb.dist || 0), __rb.opt.lift], hold: !!(P.holdsStill && P.holdsStill()), dbg: [document.hidden, document.hasFocus(), !!document.pointerLockElement, G.game.time], way: G.world.query(P.pos.x + f.x * 0.7 - 0.4, P.pos.y + 0.1, P.pos.z + f.z * 0.7 - 0.4, P.pos.x + f.x * 0.7 + 0.4, P.pos.y + 1.7, P.pos.z + f.z * 0.7 + 0.4).slice(0, 4).map((c) => [c.x0, c.x1, c.y0, c.y1, c.z0, c.z1].map(r).join('/') + ' ' + (c.mk || c.kind || c.surf || '')) }); })()`)); await shot(p, `${tag}_${li}_lift_p${p.i}`); }
          if (N === 1) throw e; await h.eval('G.Coop.begin(); 1'); await down(60000);
        }
      } catch (e) { fail(R, 'the run did not start: ' + J(await all(snap)).slice(0, 700)); await logs(); log(`---- ${R.name}: NOT to the end (not begun)`); if (!more(li)) break; await fresh(); continue; }
      await all((p) => p.eval(`__rb.opt.lift = false; G.game.dev = { god: true, speed: ${SPEED} }; __rb.clicked = 0; 1`));
      if (L.pre) await all((p) => p.eval(`${L.pre}; 1`));
      if (L.seed !== undefined) await h.eval(`G.game.seed = ${L.seed >>> 0}; if (${J(L.fields || null)}) G.game.run.fields = ${J(L.fields || null)}; 1`);
      if (L.from) { await h.eval(`G.game.enterArea(${L.from}, ${J(L.kind || (L.from % 7 === 0 ? 'boss' : L.from % 7 === 6 ? 'shop' : 'combat'))}); 1`); }
      // (what a page said in the legs before is theirs)
      if (li) for (const p of pages) if (p) { p._e0 = p.errs.length; p._en = 0; }
      let key = '', gt = 0, best = null, assist = 0, done = false, lastArea = 0, areaGt = 0, over = Date.now() + (L.max || 45) * 60000, fired = new Set(), saw = new Set(), said = new Set(), won = false;
      while (!done) {
        await sleep(1000);
        // (a page on its way back: nothing is judged meanwhile, but it has to come)
        if (!(await rearm())) { ctx.off = ctx.off || Date.now(); if (Date.now() - ctx.off > 150000) { const st = await all(async (p) => { try { return await p.eval("JSON.stringify([location.href, window.G && G.game && G.game.state, ((document.getElementById('coop-back') || {}).textContent || '').replace(/\\s+/g, ' ').slice(0, 200), document.body.innerText.slice(0, 200)])"); } catch (e) { return e.message; } }); fail(R, 'a page did not come back: ' + J(st)); for (const p of pages) if (p) await shot(p, `${tag}_${li}_away_p${p.i}`); break; } key = ''; continue; }
        if (ctx.off) { ctx.off = 0; ctx.back = (ctx.back || 0) + 1; key = ''; ctx.wall = Date.now(); }
        let s; try { s = await all(snap); } catch (e) { continue; }
        await logs(); const a = s[0], sum = (f) => s.reduce((x, q) => x + f(q), 0);
        // (seq: one after another, in the order they stand in)
        for (const ev of L.seq ? L.on.filter((x) => !fired.has(x)).slice(0, 1) : L.on) if (!fired.has(ev) && ev.when(a, s)) { fired.add(ev); log('  ## ' + (ev.name || 'event')); try { await ev.do(Object.assign(ctx, { s, R, fail: (x) => fail(R, x), L })); } catch (e) { fail(R, `${ev.name}: ${e.message.slice(0, 300)}`); } key = ''; }
        if (a.area !== lastArea && !a.lobby) {
          const j = L.jumps.find((x) => x[0] === a.area && !x.done); if (j) { j.done = 1; log(`  (on to area ${j[1]})`); await sleep(1200); await h.eval(`G.game.enterArea(${j[1]}, ${J(j[2] || (j[1] % 7 === 0 ? 'boss' : j[1] % 7 === 6 ? 'shop' : 'combat'))}); 1`); continue; }
          lastArea = a.area; areaGt = a.gt; R.areas.push([a.area, a.stage, a.kind]);
        }
        s.forEach((q, i) => { if (q.fp === false && !said.has('fp' + a.area + i)) { said.add('fp' + a.area + i); fail(R, `the world differs from the host's at area ${a.area} ${a.stage} (player ${i})`); } });
        pages.forEach((p, i) => { if (!p) return; const e = p.errs.slice(p._e0 || 0).filter((x) => !/peerjs|cdn\.jsdelivr|favicon|ERR_|world differs/i.test(x) && !(L.errs && L.errs.test(x))); if (e.length > (p._en || 0)) { p._en = e.length; const x = e[e.length - 1].slice(0, 500), k = x.slice(0, 90); if (!said.has(k)) { said.add(k); fail(R, `error on player ${i} at ${a.area} ${a.stage}: ${x}`); } } });
        // (the gates: open on every page of an area that is over, and leading to the same - one that came back has them as the host does)
        if (s.length > 1 && a.cl && a.gx && s.every((q) => q.area === a.area && !q.tr && !q.wm && q.st !== 'loading')) {
          const g0 = J([a.gx, a.gl]); if (s.every((q) => J([q.gx, q.gl]) === g0)) { ctx.gn = 0; if (!said.has('gates' + a.area + g0 + ctx.back)) { said.add('gates' + a.area + g0 + ctx.back); R.gates++; log(`     the gates alike on ${s.length} pages${ctx.back ? ' (after a page came back)' : ''}: ${a.gl} | ${a.gx}`); } }
          else if ((ctx.gn = (ctx.gn || 0) + 1) === 6) fail(R, `the gates differ at area ${a.area} ${a.stage}: ${J(s.map((q) => [q.gx, q.gl]))}`);
        } else ctx.gn = 0;
        // (everyone in the gate for some seconds and not gone yet: what each page holds of it, before the net comes to it)
        if (!L.net && !said.has('at' + a.area) && s.some((q) => (q.ut || {}).gate > 3)) { said.add('at' + a.area); log('     long in the gate: ' + (await all((p) => p.eval("(() => { const g = G.game, K = G.Coop, P = G.player, r = (v) => Math.round(v * 10) / 10; return JSON.stringify({ area: g.area, cl: !!g.areaCleared, st: g.state, tr: !!g.transitioning, rp: g.rewardPending || 0, pos: [r(P.pos.x), r(P.pos.y), r(P.pos.z)], pick: G.Tome.mustPick() ? 1 : 0, pend: G.Tome.pending(), miss: G.Tome.missing(), dead: !!P.dead, goT: K && r(K._goT || 0), who: K && K.players && [...K.players.values()].map((p) => [p.id, p.at || '', p.bn | 0, p.hb | 0, p.to ? r(p.to.x) : '', p.to ? r(p.to.z) : '', p.dead ? 1 : 0, p.dn || p.down || 0]), ex: (G.world.exits || []).map((x) => [x.type, x.open ? 1 : 0, r(x.x)]), box: G.world.triggers.filter((t) => t.kind === 'exit').map((t) => { const b = t._r || t; return [r(b.x0), r(b.x1), r(b.z0), r(b.z1)]; }) }); })()"))).join('\n       ')); }
        // (the net under a run, js/unstuck.js: never at work in a run that goes as it should; how near each of its clocks came is told)
        s.forEach((q, i) => { for (const k in q.ut || {}) R.near[k] = Math.max(R.near[k] || 0, Math.round(q.ut[k] * 10) / 10); if (q.us > (R.us[i] || 0) && !L.net) { R.us[i] = q.us; ctx.usT = i; } });
        if (ctx.usT !== undefined) { const i = ctx.usT; ctx.usT = undefined; fail(R, `the net was at work (player ${i}): ${await pages.filter(Boolean)[i].eval('G.Unstuck.done.join(" / ")')}`); }
        // (where each has been of late, told when it comes to a stop: walked to and fro, or not at all)
        s.forEach((q, i) => { const T = ((ctx.trail = ctx.trail || {})[i] = ctx.trail[i] || []), t = T[T.length - 1]; if (t && q.gt < t[0]) T.length = 0; if (!T.length || q.gt - T[T.length - 1][0] > 3) { T.push([Math.round(q.gt), ...(q.pos || []), q.goal, q.st, q.dist]); if (T.length > 24) T.shift(); } });
        // coming on: any of these, or nearer / weaker than ever since the last of them
        const k = s.map((q) => [q.area, q.stage, q.cl, q.eng, q.won, q.lobby, q.wave, q.rp, q.tomes, q.rift, q.dead, q.cards, q.kills, q.st, q.goal, q.wm, q.tr, (q.boss || []).map((b) => b[2]).join(''), J(q.at)].join('|')).join('#');
        const now = { d: sum((q) => q.dist), hp: sum((q) => q.hp), b: sum((q) => (q.boss || []).reduce((x, b) => x + b[1], 0)), p: sum((q) => q.prog) };
        const on = k !== key || !best || now.d < best.d - 0.9 || now.hp < best.hp * 0.995 - 1 || now.b < best.b * 0.998 - 1 || now.p > best.p + 0.005;
        if (on) { best = k !== key || !best ? now : { d: Math.min(best.d, now.d), hp: Math.min(best.hp, now.hp), b: Math.min(best.b, now.b), p: Math.max(best.p, now.p) }; key = k; gt = a.gt; if (a.gt < 5) gt = a.gt; }
        if (a.gt < gt) gt = a.gt; if (a.gt < areaGt) areaGt = a.gt;
        const wall = Date.now(); if (on) ctx.wall = wall;
        const stuck = a.gt - gt > STILL || wall - ctx.wall > 90000, slow = !a.lobby && a.gt - areaGt > (a.stage === 'boss' ? 900 : 480) && !said.has('slow' + a.area);
        if ((stuck || slow) && !ctx.quiet) {
          said.add('slow' + a.area);
          fail(R, `${stuck ? 'STUCK' : 'SLOW'} at area ${a.area} ${a.stage} ${a.kind} (goal ${s.map((q) => q.goal).join(',')})`);
          const d = await all((p) => p.eval('JSON.stringify(__rb.dump())')); fs.mkdirSync(out, { recursive: true }); const f = `${tag}_${li}_a${a.area}_${bad}`; fs.writeFileSync(path.join(out, f + '.json'), d.map((x) => J(JSON.parse(x), null, 1)).join('\n')); log('     ' + d.map((x) => x.slice(0, 900)).join('\n     ')); for (const i in ctx.trail) log(`     p${i} of late: ` + ctx.trail[i].map((t) => t.join(' ')).join(' | '));
          for (const p of pages) if (p) await shot(p, f + '_p' + p.i);
          if (assist++ > 1) { fail(R, 'given up'); break; }
          await all((p) => p.eval('__rb.assist = 1; 1')); key = ''; ctx.wall = wall;
        }
        s.forEach((q, i) => { if (q.won) saw.add(i); }); if (saw.size === s.length && !won) { won = true; log('  the clear screen on every page'); R.won = true; }
        if (L.until && L.until(a, s)) { R.home = R.far = true; done = true; log('  far enough'); }
        if (won && s.every((q) => q.lobby)) { R.home = true; done = true; log('  back in the hall of descent'); }
        if (Date.now() > over) { fail(R, 'out of time at area ' + a.area + ' ' + J(a).slice(0, 400)); break; }
      }
      for (const ev of L.on) if (!fired.has(ev)) fail(R, 'never came to it: ' + ev.name);
      R.t = Math.round((Date.now() - R.t) / 1000);
      log(`---- ${R.name}: ${R.far ? 'as far as asked' : R.home ? 'to the end and back in the hall' : 'NOT to the end'}${R.bad.length ? ', ' + R.bad.length + ' problem(s)' : ''}, ${R.t} s, ${N > 1 ? 'gates compared ' + R.gates + ' times, ' : ''}areas ${R.areas.map((x) => x[0] + ':' + x[1] + (x[2] && x[2] !== x[1] ? '/' + x[2] : '')).join(' ')}; the net's clocks at most ${J(R.near)}`);
      try { const e = await all(snap); if (e.some((q) => q.shut)) fail(R, 'chests that would not open: ' + e.map((q) => q.shut)); log('  chests opened ' + e.map((q) => q.cho) + ', cards ' + e.map((q) => q.cards) + ', scrolls ' + e.map((q) => q.tm) + ', screens ' + e.map((q) => q.scr) + ', of them stuck ' + e.map((q) => q.bad)); } catch (e) { /* a page gone */ }
      // (not to its end: the next leg on new pages, in a room of its own - one that goes on from here cannot)
      if (!R.home && li + 1 < o.legs.length) { if (!more(li)) break; await fresh(); }
      } catch (e) { fail(R, 'broken off: ' + String(e && e.stack || e).slice(0, 600)); log(`---- ${R.name}: NOT to the end (broken off)`); if (!more(li)) break; await fresh(); }
    }
    // the next run begins from that hall too (every leg after the first began so; the last one's is begun here)
    if (res.length && res[res.length - 1].home && !res[res.length - 1].far && !o.noNext) {
      const R = res[res.length - 1]; await all((p) => p.eval('__rb.opt.lift = true; 1'));
      try { for (const p of pages) if (p) await p.until('!!G.game.run && !G.game.run.lobby && G.game.area === 1 && !G.game._warming && !G.game.transitioning', 60000); log('  the next run began from the hall'); R.next = true; } catch (e) { fail(R, 'the next run did not begin: ' + J(await all(snap)).slice(0, 600)); }
    }
  } catch (e) { bad++; console.error(e); }
  finally { ch.close(); srv.close(); }
  console.log('\n' + res.map((r) => `${r.home && !r.bad.length ? 'ok  ' : 'FAIL'} ${r.name}${r.bad.length ? ': ' + r.bad.map((x) => x.slice(0, 160)).join(' / ') : ''}`).join('\n'));
  if (res.length < o.legs.length) { bad++; console.log(`${o.legs.length - res.length} leg(s) not begun`); }
  return { bad, res };
};
