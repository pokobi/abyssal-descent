'use strict';
// The title is for the page's start; the ways out of a run lead to the hall of descent:
//  - no run put aside: the title has 入る (first) and 設定 only;
//  - a run put aside (the pause menu's 中断して降下口へ): the page stands in the hall, the record kept; the title (the hall's own
//    タイトルへ, or the page opened again) then has 続きから first, largest, with the class, the difficulty and the area; pressed, it goes
//    straight into that run - the hall is not entered on the way;
//  - 諦めて降下口へ, the death screen's and the clear screen's 降下口へ戻る: standing in the hall, the run's 功績 paid once only;
//  - a shared run under way: leaving it the same ways goes out of the room (core.js K.quit), as before;
//  - the same on a phone (?mobile=1, touch, 844 x 390): 続きから drawn whole, not covered, and pressed into the run.
// Pictures: E:/dev-work/abyssal-descent/out/titleflow/ (TITLEFLOW_OUT to change).
//   TITLEFLOW_PORT=9950 node tests/titleflow_test.js     (the page on 9950, the browser's port 9951)
const path = require('path');
const fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.TITLEFLOW_PORT || 9950;
const OUT = process.env.TITLEFLOW_OUT || 'E:/dev-work/abyssal-descent/out/titleflow';
(async () => {
  try { fs.mkdirSync(OUT, { recursive: true }); } catch (e) { /* no pictures then */ }
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  let p = null;
  const J = async (expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const shot = async (name) => { try { await p.shot(path.join(OUT, name + '.png')); } catch (e) { /* no picture */ } };
  const boot = async (phone) => {
    p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${phone ? 'mobile=1' : 'pc=1'}`);
    if (phone) await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await p.send('Emulation.setDeviceMetricsOverride', phone ? { width: 844, height: 390, deviceScaleFactor: 1, mobile: false } : { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    // (debug: the page cannot hold the pointer headless, and would pause at once. The 功績 paid are counted)
    await p.eval(`G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.bgm && G.bgm.setVolume && G.bgm.setVolume(0); G.game.debug = true;
      window.__aw = []; { const a0 = G.Meta.award; G.Meta.award = function (o) { const r = a0.apply(this, arguments); __aw.push(o && o.end); return r; }; }
      window.__ent = 0; { const e0 = G.Lobby.enter; G.Lobby.enter = function () { __ent++; return e0.apply(this, arguments); }; }
      window.play = () => { G.ui.clearScreen(); G.game.state = 'playing'; return 1; };
      window.btns = () => [...document.querySelectorAll('.title-menu button')].map((b) => b.id).join();
      window.where = () => ({ st: G.game.state, hall: !!(G.Lobby && G.Lobby.active), stage: G.game.stage, area: G.game.area, slot: G.game.slot, run: !!(G.game.run && !G.game.run.lobby) });
      1`);
    await sleep(300);
  };
  const inHall = () => p.until("G.Lobby.active && G.game.state === 'playing' && !G.game.transitioning", 30000).then(() => true, () => false);
  const inRun = () => p.until("G.game.run && !G.game.run.lobby && !G.Lobby.active && G.game.state === 'playing' && !G.game.transitioning && !document.getElementById('fade').classList.contains('on')", 60000).then(() => true, () => false);
  const pauseTexts = () => J("G.game.state = 'paused'; G.ui.pause(); const t = (id) => { const e = document.getElementById(id); return e ? e.textContent.trim() : null; }; return { susp: t('p-susp'), quit: t('p-quit') };");
  const toTitleFromHall = async () => { await p.eval("G.game.state = 'paused'; G.ui.pause(); document.getElementById('p-quit').click(); 1"); await sleep(400); };
  const giveUp = async () => { await p.eval("G.game.state = 'paused'; G.ui.pause(); document.getElementById('p-quit').click(); 1"); await sleep(200); await p.eval("[...document.querySelectorAll('#screens .choice')].find((b) => /諦める/.test(b.textContent)).click(); 1"); await p.until("!!document.getElementById('q-title')", 15000).catch(() => {}); const q = await J("const b = document.getElementById('q-title'), o = { st: G.game.state, back: !!b, told: /撤\\s*退/.test(document.getElementById('screens').textContent) }; if (b) b.click(); return o;"); check(q.back && q.told && q.st === 'modal', 'given up: the result first, its button to the hall ' + JSON.stringify(q)); };
  // a press where the button is drawn (a phone: a touch), the button seen whole and not covered first
  const press = async (id, touch) => {
    const at = await J(`const b = document.getElementById(${JSON.stringify(id)}); if (!b) return null; const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y);
      return { x: Math.round(x), y: Math.round(y), whole: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, top: !!h && (h === b || b.contains(h)) };`);
    if (!at) return null;
    if (touch) {
      await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] });
      await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y, button: 'none' });
      await p.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1 });
      await p.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1 });
    }
    return at;
  };
  try {
    // ================= the PC =================
    await boot(false);
    // ---- the title with no run put aside
    const t0 = await J("const e = document.getElementById('t-enter'); return { btn: btns(), prim: e.classList.contains('primary') };");
    check(t0.btn === 't-enter,t-settings,t-quit' && t0.prim, 'the title with no run put aside: 入る (first), 設定 and ゲーム終了 only ' + JSON.stringify(t0));
    await sleep(1300); await shot('01_title_pc_none');

    // ---- a run, put aside from its pause menu: the hall, the record kept, nothing paid
    await p.eval("document.getElementById('t-enter').click(); 1");
    check(await inHall(), 'in: the hall');
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    check(await inRun(), 'a run begun (record 1)');
    await p.gameFor(1.5);
    const pt = await pauseTexts();
    check(pt.susp && /^(🏠)?\s*中断して降下口へ/.test(pt.susp) && /諦めて降下口へ/.test(pt.quit || '') && !/タイトル/.test(pt.quit), 'the pause menu in a run: 中断して降下口へ, 諦めて降下口へ ' + JSON.stringify(pt));
    await shot('02_pause_run_pc');
    await p.eval("document.getElementById('p-susp').click(); 1");
    check(await inHall(), 'put aside: standing in the hall ' + JSON.stringify(await J('return where();')));
    const s1 = await J("const d = G.game.loadRun(1); return { w: where(), kept: !!d, mid: !!(d && d.mid), aw: __aw.slice(), hs: G.save.data.settings.hallSlot, resume: G.Lobby.resumeSlot() };");
    check(s1.kept && s1.mid && s1.w.slot === null && s1.w.stage === 'lobby' && !s1.aw.length && s1.resume === 1, 'the record kept (with where it stood), no record slot in the hall, nothing paid, the lift goes on with it ' + JSON.stringify(s1));

    // ---- the hall's pause menu keeps タイトルへ; the title then has 続きから first and largest
    const ph = await pauseTexts();
    check(ph.quit === 'タイトルへ' || /タイトルへ$/.test(ph.quit || ''), 'the hall\'s pause menu: タイトルへ ' + JSON.stringify(ph));
    await shot('03_pause_hall_pc');
    await p.eval("document.getElementById('p-quit').click(); 1"); await sleep(400);
    const tc = await J("const c = document.getElementById('t-cont'), e = document.getElementById('t-enter'); const rc = c && c.getBoundingClientRect(), re = e.getBoundingClientRect(); return { st: G.game.state, btn: btns(), txt: c && c.textContent, prim: !!c && c.classList.contains('primary') && !e.classList.contains('primary'), big: !!rc && rc.height > re.height * 1.3 && rc.width >= re.width - 1 };");
    check(tc.st === 'title' && tc.btn === 't-cont,t-enter,t-settings,t-quit' && tc.prim && tc.big, 'the title with a run put aside: 続きから first, the gold one, larger than 入る ' + JSON.stringify(tc));
    const cn = await p.eval("(G.Classes.BY[G.game.loadRun(1).cls] || {}).name || ''");
    check(/続きから/.test(tc.txt || '') && /エリア 1/.test(tc.txt) && /ノーマル/.test(tc.txt) && !!cn && tc.txt.includes(cn), '続きから says which run: the class, the difficulty, the area ' + JSON.stringify(tc.txt));
    await sleep(1300); await shot('04_title_pc_cont');
    // the names over the hall's stations: not drawn behind the title (lobby_look.js labelsFx)
    const lb = await J("const L = G.world._lookLabels || []; return { n: L.length, shown: L.filter((s) => s.visible).length };");
    check(lb.n > 0 && lb.shown === 0, 'behind the title, no names over the stations ' + JSON.stringify(lb));
    // the same title drawn again: 続きから the same node (ui.js UI.screen keeps a screen drawn again)
    const rd = await J("const c = document.getElementById('t-cont'); G.ui.title(); return c.isConnected && document.getElementById('t-cont') === c;");
    check(rd, 'the title drawn again keeps 続きから as it is');

    // ---- 続きから: straight into the run, the hall not entered on the way
    const ent0 = await p.eval('__ent');
    await press('t-cont');
    check(await inRun(), '続きから: into the run');
    const r1 = await J("return { w: where(), ent: __ent, aw: __aw.slice() };");
    check(r1.w.slot === 1 && r1.w.area === 1 && r1.ent === ent0 && !r1.aw.length, 'the same record, area 1, and the hall was not entered on the way, nothing paid ' + JSON.stringify(r1));

    // ---- given up: the hall, the record gone, 功績 once
    await p.gameFor(0.6);
    await giveUp();
    check(await inHall(), 'given up: standing in the hall');
    await sleep(600);
    const g1 = await J("return { w: where(), kept: !!G.game.loadRun(1), aw: __aw.slice() };");
    check(!g1.kept && g1.aw.length === 1 && g1.aw[0] === 'quit' && g1.w.stage === 'lobby', 'the record gone, 功績 paid once (quit) ' + JSON.stringify(g1));
    await p.eval('play()'); await p.gameFor(0.8);
    await shot('05_given_up_in_hall_pc');
    const lb2 = await J("return (G.world._lookLabels || []).filter((s) => s.visible).length;");
    check(lb2 > 0, 'in the hall, the names over the stations are drawn again (' + lb2 + ')');

    // ---- the death screen's way back: the hall, paid once
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    check(await inRun(), 'another run');
    await p.eval('G.player.revives = 0; G.game.playerDied(); 1');
    await p.until("!!document.getElementById('d-title')", 15000).catch(() => {});
    await p.eval("document.getElementById('d-title').click(); 1");
    check(await inHall(), 'after a death: the hall');
    const d1 = await J("return { aw: __aw.slice(), kept: !!G.game.loadRun(1) };");
    check(d1.aw.length === 2 && d1.aw[1] === 'death' && !d1.kept, 'the death paid once ' + JSON.stringify(d1));

    // ---- the clear screen's way back: the hall, paid once
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    check(await inRun(), 'another run');
    await p.eval('G.game.area = G.Run.areas(); G.game.victory(); 1');
    await p.until("!!document.getElementById('v-title')", 15000).catch(() => {});
    await p.eval("document.getElementById('v-title').click(); 1");
    check(await inHall(), 'after a clear: the hall');
    const v1 = await J("return { aw: __aw.slice() };");
    check(v1.aw.length === 3, 'the clear paid once ' + JSON.stringify(v1));
    // ---- the title with nothing put aside again: 入る first
    await toTitleFromHall();
    check((await p.eval('btns()')) === 't-enter,t-settings,t-quit', 'nothing put aside: the title as it was');

    // ---- a shared run under way: giving it up leaves the room (core.js K.quit), as before
    const k1 = await J("const K = G.Coop; if (!K) return { none: 1 }; const q0 = K.quit; let q = 0; K.quit = () => { q++; }; K.live = true; G.game.leaveRun(); const r = { q, live: K.live, st: G.game.state }; K.quit = q0; K.live = false; return r;");
    check(k1.none || (k1.q === 1 && !k1.live && k1.st === 'title'), 'a shared run under way: leaving goes out of the room ' + JSON.stringify(k1));

    // ---- a run put aside, for the phone (the same browser's save)
    await p.eval("document.getElementById('t-enter').click(); 1");
    check(await inHall(), 'in again');
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    check(await inRun(), 'a run for the phone');
    await p.gameFor(0.6);
    await p.eval("G.game.state = 'paused'; G.ui.pause(); document.getElementById('p-susp').click(); 1");
    check(await inHall(), 'put aside again');
    const errs = p.errs.filter((e) => !/WebGL|CONTEXT_LOST|context lost|favicon/i.test(e));
    check(!errs.length, 'PC: no errors ' + errs.slice(0, 3).join(' | ').slice(0, 600));
    await p.close();

    // ================= a phone (the page opened again) =================
    await boot(true);
    const mt = await J("const c = document.getElementById('t-cont'); return { btn: btns(), txt: c && c.textContent };");
    check(mt.btn === 't-cont,t-enter,t-settings,t-quit' && /エリア 1/.test(mt.txt || ''), 'phone, the page opened again: 続きから first ' + JSON.stringify(mt));
    await sleep(1300); await shot('06_title_phone_cont');
    const ent1 = await p.eval('__ent');
    const at = await press('t-cont', true);
    check(at && at.whole && at.top, '続きから drawn whole on the phone, not covered ' + JSON.stringify(at));
    check(await inRun(), 'phone: 続きから pressed into the run');
    check((await p.eval('__ent')) === ent1, 'phone: the hall not entered on the way');
    await p.gameFor(0.6);
    const mp = await pauseTexts();
    check(/諦めて降下口へ/.test(mp.quit || '') && /中断して降下口へ/.test(mp.susp || ''), 'phone pause: 中断して降下口へ, 諦めて降下口へ ' + JSON.stringify(mp));
    await shot('07_pause_run_phone');
    await p.eval('play()');
    await giveUp();
    check(await inHall(), 'phone: given up, in the hall');
    const ma = await J("return { aw: __aw.slice(), kept: !!G.game.loadRun(1) };");
    check(ma.aw.length === 1 && !ma.kept, 'phone: paid once, the record gone ' + JSON.stringify(ma));
    await p.eval('play()'); await p.gameFor(0.8);
    await shot('08_given_up_in_hall_phone');
    await toTitleFromHall();
    check((await p.eval('btns()')) === 't-enter,t-settings,t-quit', 'phone: the title with nothing put aside');
    await sleep(1300); await shot('09_title_phone_none');
    const errs2 = p.errs.filter((e) => !/WebGL|CONTEXT_LOST|context lost|favicon/i.test(e));
    check(!errs2.length, 'phone: no errors ' + errs2.slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nTITLEFLOW TEST FAILED (${fails.length})` : '\nTITLEFLOW TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
