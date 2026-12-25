'use strict';
// The run's clock (js/runclock.js): one clock (GM.run.playT, the HUD's and the result screens'), counted in played time - not slowed with
// the world, not counted while the game is stopped (a menu), the tab hidden, an area made, the revive prompt; the areas' times kept; carried
// through a mid-area save; the run written down once whatever its end (clear, death, quit), the fastest clear kept; the 功績 breakdown's
// クリアタイム row, and the 功績 themselves as they were (the bonus is not set).
//   node tests/runtime_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9841;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; delete G.save.data.runlog; 1");
    const start = async () => {
      await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
      await p.running(null, 90000);
      await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = null; 1");
    };
    await start();

    // ---- the format
    check(await p.eval("G.U.time(754) === '12:34' && G.U.time(59.9) === '0:59' && G.U.time(3723) === '1:02:03'"), 'the time reads 12:34, and 1:02:03 past an hour');

    // ---- what is counted (the steps of one evaluation: no frame of the page comes between them)
    const st = await J(p, `const GM = G.game, r = GM.run, n = 30, d = 0.033;
      const step = () => { const a = r.playT || 0, g = GM.time; GM.step(d, n); return { t: +((r.playT || 0) - a).toFixed(3), g: +(GM.time - g).toFixed(3) }; };
      GM.state = 'playing'; const play = step();
      GM.state = 'paused'; const paused = step(); GM.state = 'modal'; const modal = step(); GM.state = 'playing';
      const tk = G.Duel.timeK; G.Duel.timeK = () => 0.3; const slow = step(); G.Duel.timeK = tk;
      Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); const hidden = step(); delete document.hidden;
      GM.transitioning = true; const trans = step(); GM.transitioning = false;
      GM.dev = { speed: 2 }; const fast = step(); GM.dev = null;
      GM.state = 'inv'; const inv = step(); GM.state = 'playing';
      return { play, paused, modal, slow, hidden, trans, fast, inv, hud: r.playT };`);
    const want = 30 * 0.033;
    check(Math.abs(st.play.t - want) < 0.01, `playing: ${st.play.t} s counted for ${want.toFixed(2)} s of frames`);
    check(st.paused.t === 0 && st.modal.t === 0, `a menu that stops the game: nothing counted (${st.paused.t}, ${st.modal.t})`);
    check(Math.abs(st.slow.t - want) < 0.01 && st.slow.g < want * 0.5, `the world slowed (a parry): the run's time is the time played (${st.slow.t} s; the game's own ${st.slow.g} s)`);
    check(st.hidden.t === 0, `a hidden tab: nothing counted (${st.hidden.t})`);
    check(st.trans.t === 0, `between areas (the fade, the area made): nothing counted (${st.trans.t})`);
    check(Math.abs(st.fast.t - want * 2) < 0.02, `a developer's speed x2 counts double (${st.fast.t})`);
    check(Math.abs(st.inv.t - want) < 0.01, `the bag open, the world going on: counted (${st.inv.t})`);
    // real frames of the page: paused, nothing; playing, about the wall clock
    const pz = await J(p, "G.game.state = 'paused'; return G.game.run.playT;"); await sleep(1500);
    const pz2 = await J(p, "const t = G.game.run.playT; G.game.state = 'playing'; return t;");
    check(pz2 === pz, `the pause menu up for 1.5 s: the clock stood (${pz} -> ${pz2})`);
    const w0 = await J(p, 'return [G.game.run.playT, performance.now()];'); await sleep(2000);
    const w1 = await J(p, 'return [G.game.run.playT, performance.now()];');
    const dt = w1[0] - w0[0], wall = (w1[1] - w0[1]) / 1000;
    check(dt > wall * 0.5 && dt <= wall + 0.1, `playing for ${wall.toFixed(2)} s of the wall clock: ${dt.toFixed(2)} s counted (frames of at most 0.05 s)`);
    check(await p.eval("G.game.run.playT === G.game.run.selfT"), 'alone, the own time is the run\'s time');

    // ---- the areas, and a mid-area save taken up again
    await p.eval("G.game.run.playT += 100; G.game.transitioning = false; G.game.enterArea(2, 'shop'); 1");
    await p.until("G.game.area === 2 && !G.game._warming", 30000);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.step(0.033, 30); 1");
    const ar = await J(p, "const r = G.game.run; return { log: r.areaLog, cur: r.areaCur, all: G.RunClock.areas() };");
    check(ar.log.length === 1 && ar.log[0][0] === 1 && ar.log[0][1] === 'combat' && ar.log[0][2] > 100, `the first area closed as the second began: ${JSON.stringify(ar.log)}`);
    check(ar.cur && ar.cur[0] === 2 && ar.cur[1] === 'shop' && ar.all.length === 2 && ar.all[1][2] >= 0.9, `the area you are in runs on: ${JSON.stringify(ar.all)}`);
    const ms = await J(p, "const GM = G.game; GM.state = 'paused'; G.MidSave.tick(); const d = GM.loadRun(1); const t = GM.run.playT; GM.toTitle(); return { t, mid: d && d.mid ? d.mid.run.playT : null };");
    check(ms.mid !== null && Math.abs(ms.mid - ms.t) < 0.01, `the mid-area save keeps the time (${ms.mid})`);
    await p.eval("G.game.continueRun(1); 1");
    await p.running(null, 90000);
    const cr = await J(p, "const r = G.game.run; return { t: r.playT, log: r.areaLog, cur: r.areaCur, area: G.game.area };");
    check(cr.area === 2 && Math.abs(cr.t - ms.t) < 0.2 && cr.log.length === 1 && cr.cur && cr.cur[0] === 2, `taken up again: the time goes on from ${cr.t.toFixed(1)} s, the areas kept`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // ---- a death: written down once, the row on the death screen, the 功績 as the table says
    await p.eval("G.player.revives = 0; G.game.area = 8; G.game.areaCleared = false; G.player.hp = 0; G.game.playerDied(); 1");
    await p.until("!!document.querySelector('#screens .ne-merit')", 15000);
    const de = await J(p, `const GM = G.game, M = G.Meta, B = G.save.data.runlog, L = B.recent['normal|' + GM.run.cls] || [];
      const t = GM.run.playT; GM.step(0.033, 30); const t2 = GM.run.playT; GM.recordRun(); G.RunClock.end('quit');
      const box = document.querySelector('#screens .ne-merit').textContent.replace(/\\s+/g, ' ');
      return { n: (B.recent['normal|' + GM.run.cls] || []).length, e: L[0] && L[0].e, a: L[0] && L[0].a, lt: L[0] && L[0].t, t, t2, box, total: M.last && M.last.total, base: M.calc({ diff: { id: 'normal', lv: 0 }, bosses: 1 }).total,
        want: (() => { const w = M.calc({ diff: { id: 'normal', lv: 0 }, bosses: 1 }); M.timeBonus(w, { playT: t }, 8); return w.total; })(), last: B.last && B.last.log.length, fmt: G.U.time(t) };`);
    check(de.n === 1 && de.e === 'd' && de.a === 8 && Math.abs(de.lt - de.t) < 0.1, `a death: one entry (${de.e}, area ${de.a}, ${de.lt} s)`);
    check(de.t2 === de.t, `...and the clock stopped with it (${de.t} -> ${de.t2})`);
    check(/経過時間/.test(de.box) && !/クリアタイム/.test(de.box) && de.box.includes(de.fmt), `the death screen's 功績 shows 経過時間 ${de.fmt}: ${de.box.slice(0, 140)}`);
    // (eight areas in under two minutes: the quick run's bonus in full on top of the table's 20)
    check(de.total === de.want && de.base === 20 && de.want === 26, `the 功績 are as the table says, with the time's bonus: +${de.total} (${de.base} -> ${de.want})`);
    check(de.last === 2, `the last run's areas are kept (${de.last})`);

    // ---- a clear: written down once, the fastest kept, the row on the clear screen
    await start();
    const cl = await J(p, `const GM = G.game, M = G.Meta, R = G.Run; GM.run.playT = 1234.5; GM.area = R.areas(); GM.areaCleared = true;
      GM.victory(); GM.victory(); GM.recordRun();
      const B = G.save.data.runlog, L = B.recent['normal|' + GM.run.cls] || [], box = document.querySelector('#screens .ne-merit');
      const res = M.last, wr = M.calc({ diff: { id: 'normal', lv: 0 }, bosses: Math.floor(R.areas() / R.CYCLE), clear: true, first: res && res.rows.some((r) => r.label === '初めてのクリア'), lanterns: 0, lanternsOn: R.revivesAllowed() });
      M.timeBonus(wr, { playT: 1234.5 }, R.areas()); const want = wr.total;
      return { n: L.length, e: L[0] && L[0].e, best: G.RunClock.best('normal'), mine: G.RunClock.best('normal', GM.run.cls), box: box ? box.textContent.replace(/\\s+/g, ' ') : '', total: res && res.total, want, stat: [...document.querySelectorAll('#screens .stat-box')].map((b) => b.textContent).join('|') };`);
    check(cl.n === 2 && cl.e === 'c', `a clear: one more entry (${cl.n} in all, the newest ${cl.e})`);
    check(cl.best && cl.best.t === 1234.5 && cl.mine && cl.mine.t === 1234.5, `the fastest clear kept: ${cl.best && cl.best.t} s`);
    check(/クリアタイム\s*20:34/.test(cl.box) && /20:34/.test(cl.stat), `the clear screen: クリアタイム 20:34 (${cl.box.slice(0, 160)})`);
    check(cl.total === cl.want, `the 功績 of the clear as the table says: +${cl.total} (${cl.want})`);
    // a slower clear does not take the best's place
    await start();
    await p.eval("G.game.run.playT = 2000; G.game.area = G.Run.areas(); G.game.victory(); 1");
    check(await p.eval("G.RunClock.best('normal').t === 1234.5"), 'a slower clear leaves the fastest as it was');

    // ---- giving it up (the pause menu: its confirmation, then the result screen - its numbers, its 功績 paid once, the world standing still)
    await start();
    const qu = await J(p, `const GM = G.game, M = G.Meta, R = G.Run; GM.run.playT = 77; const cls = GM.run.cls;
      GM.area = R.CYCLE; GM.stage = 'boss'; GM.areaCleared = true; // (past the first guardian)
      const toasts = [], t0 = G.ui.toast; G.ui.toast = function (t) { toasts.push(String(t)); return t0.apply(this, arguments); };
      const g0 = M.got(); GM.state = 'paused'; G.ui.pause(); document.querySelector('#screens #p-quit').click();
      const ask = (document.querySelector('#screens .panel') || {}).textContent || '';
      { const c = document.querySelector('#screens .choice'); c.click(); if (c.classList.contains('on')) c.click(); } G.ui.toast = t0;
      const L = G.save.data.runlog.recent['normal|' + cls], pan = document.querySelector('#screens .retreat-panel');
      const w = M.calc({ diff: { id: 'normal', lv: 0 }, bosses: 1 }); M.timeBonus(w, { playT: 77 }, R.CYCLE);
      return { n: L.length, e: L[0].e, t: L[0].t, ask, pan: !!pan, head: pan ? pan.querySelector('.ne-word').textContent : '', text: pan ? pan.textContent.replace(/\\s+/g, ' ') : '',
        boxes: pan ? pan.querySelectorAll('.ne-stats > p').length : 0, res: pan ? (pan.querySelector('.ne-merit') || {}).textContent || '' : '', btns: pan ? [...pan.querySelectorAll('button')].map((x) => x.id) : [],
        total: M.last && M.last.total, mine: !!M.last && M.last.run === GM.run, paid: GM.run.metaPaid, gain: M.got() - g0, want: w.total, state: GM.state, kept: !!GM.loadRun(1), hud: G.ui.el.hud && getComputedStyle(G.ui.el.hud).display, toasts };`);
    check(/諦めますか/.test(qu.ask) && /功績も入ります/.test(qu.ask) && /戦績/.test(qu.ask), `the confirmation says the record stays and the points are paid (${qu.ask.replace(/\s+/g, ' ').slice(0, 80)})`);
    check(qu.n === 4 && qu.e === 'q' && qu.t === 77, `given up: one entry (${qu.e}, ${qu.t} s)`);
    check(qu.pan && qu.head === 'RETREAT' && /撤退/.test(qu.text) && qu.boxes === 7 && /経過時間/.test(qu.text) && !/致命傷|YOU DIED|生存時間/.test(qu.text), `the result screen: ${qu.head}, ${qu.boxes} boxes (${qu.text.slice(0, 140)})`);
    check(qu.btns.join() === 'q-title,q-retry', `...its buttons: back to the hall, the same again (${qu.btns.join()})`);
    check(qu.mine && qu.paid === 1 && qu.total === qu.want && qu.want === 26 && qu.gain === qu.total, `the 功績 paid as the table says, past one guardian in 77 s: +${qu.total} (gain ${qu.gain}, want ${qu.want})`);
    check(qu.res.includes('+' + qu.total) && /守護者 1体/.test(qu.res), `...and shown on it: ${qu.res.replace(/\s+/g, ' ').slice(0, 120)}`);
    check(!qu.toasts.some((t) => /\+\d/.test(t)), `no notice of the points besides the screen (${qu.toasts.join(' | ') || 'none'})`);
    check(qu.state === 'modal' && !qu.kept, `the game stands behind it (${qu.state}); the saved run is gone (続きから brings nothing back)`);
    // behind the screen: no time, no harm; Esc / I / Tab / a second give-up change nothing; a mid-area save writes nothing back
    const q2 = await J(p, `const GM = G.game, M = G.Meta, P = G.player; const t = GM.time, pt = GM.run.playT, hp = P.hp, g = M.got();
      for (const code of ['Escape', 'KeyI', 'Tab']) window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code === 'Escape' ? 'Escape' : code, bubbles: true }));
      GM.abandon(); const again = M.award({ end: 'quit' }); G.MidSave.tick();
      return { t, pt, hp, g, again, inv: G.InvUI.isOpen(), pan: !!document.querySelector('#screens .retreat-panel'), pause: !!document.querySelector('#screens #p-resume'), state: GM.state, kept: !!GM.loadRun(1) };`);
    await sleep(1200);
    const q3 = await J(p, "const GM = G.game; return { t: GM.time, pt: GM.run.playT, hp: G.player.hp, g: G.Meta.got(), n: G.save.data.runlog.recent['normal|' + GM.run.cls].length, state: GM.state, pan: !!document.querySelector('#screens .retreat-panel') };");
    check(q2.pan && !q2.pause && !q2.inv && q2.state === 'modal' && q3.state === 'modal' && q3.pan, `Esc, I and Tab on it: still up, no pause menu, no bag (${q3.state})`);
    check(q3.t === q2.t && q3.pt === q2.pt && q3.hp === q2.hp, `1.2 s behind it: the world's time, the run's time and the hp stood (${q2.t.toFixed(2)} -> ${q3.t.toFixed(2)})`);
    check(q2.again === null && q3.g === q2.g && q3.n === 4 && !q2.kept, `given up again / paid again: nothing more (${q3.g} points, ${q3.n} entries); no save written back`);
    // back to the hall from it
    await p.eval("document.querySelector('#screens #q-title').click(); 1");
    await p.until("G.Lobby && G.Lobby.active && !document.querySelector('#screens .retreat-panel')", 30000);
    check(await p.eval("G.save.data.runlog.recent['normal|' + G.game.run.cls].length === 4 && !G.game.loadRun(1)"), 'back in the hall: still one entry for it, no run to go on with');

    // ---- the bonus: not set (nothing changes); its line when it is
    const bo = await J(p, `const M = G.Meta, set = M.TIME_BONUS; M.TIME_BONUS = null; const off = M.timeBonusX(100, 10) === 1;
      const B = { max: 0.3, full: 60, zero: 150 }; const x = [M.timeBonusX(600, 10, B), M.timeBonusX(1500, 10, B), M.timeBonusX(1050, 10, B), M.timeBonusX(300, 10, B)];
      const res = M.calc({ diff: { id: 'normal', lv: 0 }, bosses: 1 }), t0 = res.total; M.timeBonus(res, { playT: 90 }, 1);
      M.TIME_BONUS = set;
      // (as it is set: full at 90 s an area, nothing extra from 210 s, half way between at 150 s)
      const live = [M.timeBonusX(900, 10), M.timeBonusX(2100, 10), M.timeBonusX(1500, 10)];
      const r2 = M.calc({ diff: { id: 'normal', lv: 0 }, bosses: 1 }), b2 = r2.total; M.timeBonus(r2, { playT: 60 }, 1);
      return { off, x, t0, t1: res.total, row: res.rows[res.rows.length - 1], set, live, b2, a2: r2.total, row2: r2.rows[r2.rows.length - 1] };`);
    check(bo.set && bo.set.max === 0.3 && bo.set.full === 90 && bo.set.zero === 210 && Math.abs(bo.live[0] - 1.3) < 1e-9 && bo.live[1] === 1 && Math.abs(bo.live[2] - 1.15) < 1e-9,
      `the bonus as it is set: x1.3 at 90 s an area, x1 from 210 s, x1.15 at 150 s (${JSON.stringify(bo.set)} ${bo.live.map((v) => v.toFixed(2)).join(' ')})`);
    check(bo.b2 > 0 ? (bo.a2 === Math.round(bo.b2 * 1.3) || bo.a2 > bo.b2) && bo.row2.x === 1.3 : bo.row2.x === undefined, `a quick run is paid more, and its row says by how much (${bo.b2} -> ${bo.a2}, x${bo.row2.x})`);
    check(bo.off && bo.t0 === bo.t1 && bo.row.label === '経過時間' && bo.row.t === 90 && bo.row.x === undefined, 'M.TIME_BONUS = null: the row shows the time, the 功績 untouched');
    check(Math.abs(bo.x[0] - 1.3) < 1e-9 && bo.x[1] === 1 && Math.abs(bo.x[2] - 1.15) < 1e-9 && Math.abs(bo.x[3] - 1.3) < 1e-9, `once set, a straight line from x1.3 to x1 (${bo.x.map((v) => v.toFixed(2)).join(' ')})`);

    // ---- two pages writing the same save: the fastest of both, every run of both
    const mg = await J(p, `const m = G.saveMerge.runlog;
      const a = { best: { normal: { soldier: { t: 900, at: 1 } } }, recent: { 'normal|soldier': [{ id: 'a', at: 1, t: 900, e: 'c' }] }, last: { at: 1 } };
      const b = { best: { normal: { soldier: { t: 1200, at: 2 } }, hard: { heavy: { t: 3000, at: 2 } } }, recent: { 'normal|soldier': [{ id: 'b', at: 2, t: 1200, e: 'c' }, { id: 'a', at: 1, t: 900, e: 'c' }] }, last: { at: 2 } };
      const o = m(a, b); return { best: o.best.normal.soldier.t, hard: !!o.best.hard, n: o.recent['normal|soldier'].length, first: o.recent['normal|soldier'][0].id, last: o.last.at };`);
    check(mg.best === 900 && mg.hard && mg.n === 2 && mg.first === 'b' && mg.last === 2, `two pages' records taken together: fastest ${mg.best}, ${mg.n} runs`);
    // the size kept: 20 runs a difficulty and class
    await start();
    const cap = await J(p, `const RC = G.RunClock, GM = G.game; let n = 0; for (let i = 0; i < 25; i++) { GM.run._timeEnd = undefined; RC.end('death'); n++; }
      const s = JSON.stringify(G.save.data.runlog); return { len: G.save.data.runlog.recent['normal|' + GM.run.cls].length, bytes: s.length };`);
    check(cap.len === 20, `only the last 20 runs are kept (${cap.len}); the whole record ${cap.bytes} bytes`);
    await sleep(200);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nRUNTIME TEST FAILED (${fails.length})` : '\nRUNTIME TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
