'use strict';
// What the waves of a fight show, on a guest's screen as on the host's (js/game.js startWave / updateEnrage, js/enemies.js E.restSet,
// js/coop/host.js objSnap / sendEnrage / startWave, js/coop/client.js wv / en / o). A guest's page runs no waves of its own (client.js tame):
//  1. the objective panel: the guest shows the host's line and sub-line (第n波/m, the foes left) - from the moment the area is built
//     (the 'area' message carries it: the host's count of foes is for every player, the guest's own build would count fewer);
//  2. a wave's coming: the guest gets the same word in the feed, the same banner and the boons that answer a wave (onWave);
//  3. the last foes: pointed at on the guest when the host points at them (E.restSet), and not before;
//  4. the frenzy's clock (hard / extra): the guest's gauge runs from the host's (on, grace, time), and steps up with it;
//  5. a guest who drops out and comes back finds the panel, the pointer and the clock as the host has them;
//  6. the first fight after a guardian's: the panel is the host's there too (GM.bossEngaged left on from it kept every word of it out);
//  7. no errors on any page.
//   COOP_PORT=9952 node tests/coop/wave_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9952;
const AREA0 = 6;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [], errs = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'W' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    const h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000);
    await h.booted();
    console.log('      (the host is up)');
    await sleep(300);
    let g = await ch.page(url('Guest'));
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 120000);
    console.log('      (the guest is in the room)');
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 90000);
    for (const pg of [h, g]) await pg.running(undefined, 120000);
    const play = 'G.ui.clearScreen(); G.game.state = "playing"; 1';
    // (what the guest's page says and plays: the feed, the banner, the toasts, the boons' onWave)
    const SPY = `(() => { if (window.__cue) return 1; window.__cue = []; const U = G.ui, B = G.buffs;
      for (const k of ['feed', 'banner', 'toast']) { const f = U[k]; U[k] = function (a, b) { window.__cue.push([k, String(a), String(b || '')]); return f.apply(U, arguments); }; }
      const em = B.emit; B.emit = function (n, a) { if (n === 'onWave') window.__cue.push(['onWave', String(a && a.wave), '']); return em.apply(B, arguments); }; return 1; })()`;
    await g.eval(SPY);

    // ---------------- into an area of waves the host's kill can carry on (not a rite: its waves wait on the altars) ----------------
    let area = AREA0, kind = '', guestFirst = null, hostFirst = null;
    for (let tries = 0; tries < 6; tries++) {
      await g.eval('G.Coop.fpOk = undefined; 1');
      await h.eval(`G.game.area = ${area - 1}; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.Coop.go(${area}, 'combat'); 1`);
      await g.until(`G.game.area === ${area} && G.game.stage === 'combat' && G.Coop.fpOk !== undefined`, 90000);
      // (the guest's panel as it stands the moment its area is built, before the host's next beat)
      guestFirst = await g.eval('(() => { const O = G.game.objective; return O ? JSON.stringify([O.kind, O.text()]) : "null"; })()');
      hostFirst = await h.eval('(() => { const O = G.game.objective; return O ? JSON.stringify([O.kind, O.text(), O.wave]) : "null"; })()');
      kind = JSON.parse(hostFirst)[0];
      if (kind !== 'ritual') break;
      area++;
    }
    for (const pg of [h, g]) await pg.running(undefined, 120000);
    await h.eval(play); await g.eval(play);
    await h.eval('G.game.dev = { god: true, speed: 1, freeze: true }; G.game.run.arrGo = 1; 1');
    await g.eval('G.game.dev = { god: true, speed: 1, freeze: true }; 1');
    // (a survival area ends on its clock, some 40 s: the test takes longer than that - a guest dropping out and coming back, on a busy
    // machine - and the end of the area took the panel, the frenzy and the last foes with it. Its clock is given ten minutes more on the
    // host, which keeps it for every page)
    if (kind === 'survive') await h.eval('G.game.objective.dur += 600; 1');
    check(await g.eval('G.Coop.fpOk') === true, `the guest builds the same area as the host (area ${area}, ${kind})`);
    check(kind !== 'ritual', 'an area whose waves follow the kills');

    // ---------------- 1. the panel ----------------
    {
      const gf = JSON.parse(guestFirst), hf = JSON.parse(hostFirst);
      // (a survival line counts down seconds: only its words are compared)
      const same = kind === 'survive' ? gf[1].replace(/\d+/g, '#') === hf[1].replace(/\d+/g, '#') : gf[1] === hf[1] || hf[2] > 0;
      check(gf[0] === hf[0] && same, `the guest's panel is the host's from the moment the area is built (guest "${gf[1]}" / host "${hf[1]}")`);
    }
    // (two waves at the least: the host is the one that keeps them)
    await h.eval('(() => { const O = G.game.objective; if (O.waves.length < 2) { O.waves.push({ n: 1, defs: [O.waves[0].defs[0]] }); O.total += 1; } return 1; })()');
    await h.until('G.game.objective.wave >= 1', 20000);
    const panel = (pg) => pg.eval('(() => { const O = G.game.objective; return JSON.stringify([O.text(), O.sub ? O.sub() : ""]); })()');
    const waitSame = async (ms, norm) => {
      const t0 = Date.now(); let a = null, b = null; norm = norm || ((x) => x);
      while (Date.now() - t0 < ms) { a = await panel(h); b = await panel(g); if (norm(a) === norm(b)) return { ok: true, a, b }; await sleep(150); }
      return { ok: false, a, b };
    };
    const normS = kind === 'survive' ? (x) => x.replace(/\d+(?=<\/b>秒|秒)/g, '#').replace(/残り <b>\d+<\/b>/g, '残り #') : null;
    let r = await waitSame(8000, normS);
    check(r.ok, `wave 1: the guest's line and sub-line are the host's (host ${r.a} / guest ${r.b})`);
    check(!r.ok || /第1波\//.test(r.b) || kind === 'survive' && /第\d+波/.test(r.b), 'and the guest\'s sub-line shows 第1波/n');
    check(await g.eval('!!G.ui.el.objective._nh && !!G.ui.el.objective._nh.sub.textContent.trim() && G.ui.el.objective.style.display !== "none"'), 'the guest\'s panel is on the screen with its sub-line');

    // ---------------- 3. the last foes (before wave 2: the host's foes of wave 1 down to one) ----------------
    const restIds = (pg) => pg.eval('(() => { const s = G.enemies.restSet(); return JSON.stringify(s ? [...s].map((e) => e._nid).sort((a, b) => a - b) : null); })()');
    const hostAlive = await h.eval('G.enemies.restLeft().length');
    if (hostAlive > 2) {
      await h.eval('G.player.lastHurtT = G.game.time; for (const e of G.enemies.restLeft()) e.lastHitT = G.game.time; 1');
      await sleep(1200);
      check(await restIds(g) === 'null', `with ${hostAlive} foes in the fight, the guest points at none (host: ${await restIds(h)})`);
    }
    // (the host's foes but one taken away, wave 2 kept back while the pointer is looked at. Taken away again while it is waited for: a
    // survival area brings a foe every few seconds besides its waves (its beat held off here too), and a foe that splits as it dies
    // leaves its young - the pointer rightly waits on those, and the test saw five foes left)
    const BUTONE = '(() => { const O = G.game.objective; O.waveT = 1e9; O.tickT = 1e9; const l = G.enemies.restLeft(); for (const e of l.slice(1)) { e.hp = 0; G.combat.killEnemy(e, { src: "bullet" }, 0); } return 1; })()';
    await h.eval('G.game.startWave0 = G.game.startWave; G.game.startWave = () => {}; 1');
    await h.eval(BUTONE);
    {
      const t0 = Date.now(); let a = null, b = null;
      while (Date.now() - t0 < 8000) { a = await restIds(h); b = await restIds(g); if (a !== 'null' && a === b) break; await h.eval(BUTONE); await sleep(150); }
      const why = a !== 'null' && a === b ? '' : ' ' + await h.eval('(() => { const GM = G.game, l = G.enemies.restLeft(); return JSON.stringify({ left: l.map((e) => e.def.id + (e.state ? ":" + e.state : "")), state: GM.state, stage: GM.stage, cleared: GM.areaCleared, quiet: +(GM.time - Math.max(G.player.lastHurtT || -99, GM.areaStartT || 0, ...l.map((e) => e.lastHitT || -99))).toFixed(1) }); })()');
      check(a !== 'null' && a === b, `one foe left: the guest points at the same last foe as the host (host ${a} / guest ${b})${why}`);
      check(await g.eval('[...G.enemies.marks.values()].some((m) => m.style.display !== "none") || G.enemies.marks.size > 0'), 'and the guest\'s edge mark for it exists');
    }

    // ---------------- 2. a wave's coming ----------------
    // (a survival area for two brings a foe every few seconds from the host besides, so it may never stand empty: its wave comes by its clock)
    await g.eval('window.__cue.length = 0; 1');
    await h.eval('(() => { const GM = G.game; GM.startWave = GM.startWave0; delete GM.startWave0; for (const e of G.enemies.restLeft()) { e.hp = 0; G.combat.killEnemy(e, { src: "bullet" }, 0); } GM.objective.waveT = 0.2; const O = GM.objective; if (O.kind === "survive") O.t = O.dur * O.wave / O.waves.length + 0.1; return 1; })()');
    await h.until('G.game.objective.wave >= 2', 20000);
    const n = await h.eval('G.game.objective.waves.length');
    await g.until('window.__cue.some((c) => c[0] === "banner")', 10000).catch(() => {});
    const cue = JSON.parse(await g.eval('JSON.stringify(window.__cue)'));
    console.log('      the guest\'s cues: ' + cue.map((c) => c.join(':')).join(' | ').slice(0, 400));
    check(cue.some((c) => c[0] === 'feed' && c[1].includes(`第2波/${n}`)), `the guest's feed says 第2波/${n}`);
    check(cue.some((c) => c[0] === 'banner' && c[1] === `第2波/${n}`), `the guest's banner says 第2波/${n}`);
    check(cue.some((c) => c[0] === 'onWave' && c[1] === '2'), 'the guest\'s boons hear the wave (onWave 2)');
    if (kind === 'hunt' && await h.eval('G.enemies.list.some((e) => e.alive && e.marked && e.waveNo === 2)')) check(cue.some((c) => c[0] === 'toast' && /標的出現/.test(c[1])), 'the guest is told of the marked foe');
    r = await waitSame(8000, normS);
    check(r.ok && (kind === 'survive' || /第2波\//.test(r.b)), `wave 2: the guest's panel is the host's (host ${r.a} / guest ${r.b})`);
    check(await restIds(g) === 'null' || await restIds(h) !== 'null', 'a fresh wave in full: the guest no longer points at last foes the host does not');

    // ---------------- 4. the frenzy's clock ----------------
    const EN = '(() => { const E = G.game.enrage; return JSON.stringify({ on: E.on, lv: E.lv, g: Math.round(E.grace), t: E.t }); })()';
    await h.eval("G.Run.cur = Object.assign({}, G.Run.cur, { id: 'hard' }); G.game.enrage.t = 0; 1");
    await h.until('G.game.enrage.on', 10000);
    await g.until('G.game.enrage.on', 10000).catch(() => {});
    let he = JSON.parse(await h.eval(EN)), ge = JSON.parse(await g.eval(EN));
    check(ge.on && ge.g === he.g && Math.abs(ge.t - he.t) < 2, `the guest's frenzy clock runs with the host's (host ${JSON.stringify(he)} / guest ${JSON.stringify(ge)})`);
    // (the panel is drawn again a few times a second: looked for over a few seconds, not in the frame the clock came)
    check(await g.until('/激化まで/.test(G.ui.el.objective.innerHTML)', 5000).then(() => true, () => false), 'the guest\'s panel shows the time to the frenzy');
    await h.eval('G.game.enrage.t = G.game.enrage.grace + 1; 1');
    await g.until('G.game.enrage.lv >= 1', 10000).catch(() => {});
    // (the step's word sets the level at once; the clock it carries is taken up at the guest's next frame)
    await g.frames(3);
    he = JSON.parse(await h.eval(EN)); ge = JSON.parse(await g.eval(EN));
    check(he.lv >= 1 && ge.lv === he.lv && Math.abs(ge.t - he.t) < 2, `it steps up on the guest with the host's (host lv ${he.lv} / guest lv ${ge.lv})`);
    check(await g.until('/激化(<b>| )Lv1/.test(G.ui.el.objective.innerHTML)', 5000).then(() => true, () => false), 'the guest\'s panel shows 激化 Lv1');
    check(await g.eval('window.__cue.some((c) => c[0] === "toast" && /被ダメージ\\+15%/.test(c[1]))'), 'the guest is told as the host is, in the same words');

    // ---------------- 5. a guest who drops out and comes back ----------------
    errs.push(...g.errs);
    await g.close();
    await h.until('G.Coop.players.size === 1', 30000).catch(() => {});
    g = await ch.page(url('Guest'));
    await g.until(`window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.world && G.game.area === ${area} && G.Coop.fpOk !== undefined`, 180000);
    await g.eval(off);
    await g.running(undefined, 120000);
    await g.eval('G.game.dev = { god: true, speed: 1, freeze: true }; ' + play);
    r = await waitSame(8000, normS);
    check(r.ok, `back again: the guest's panel is the host's (host ${r.a} / guest ${r.b})`);
    await g.until('G.game.enrage.on', 10000).catch(() => {});
    // (the guest's clock is the one its last frame left: a page come back in draws its first frames slowly - a few of them run first)
    await g.frames(3);
    he = JSON.parse(await h.eval(EN)); ge = JSON.parse(await g.eval(EN));
    check(ge.on && ge.lv === he.lv && Math.abs(ge.t - he.t) < 2, `and the frenzy's clock as the host has it (host ${JSON.stringify(he)} / guest ${JSON.stringify(ge)})`);
    await h.eval(BUTONE);
    {
      const t0 = Date.now(); let a = null, b = null;
      while (Date.now() - t0 < 8000) { a = await restIds(h); b = await restIds(g); if (a !== 'null' && a === b) break; await h.eval(BUTONE); await sleep(150); }
      check(a !== 'null' && a === b, `and points at the last foe as the host does (host ${a} / guest ${b})`);
    }
    await h.eval("G.Run.cur = Object.assign({}, G.Run.cur, { id: 'normal' }); 1");

    // ---------------- 6. the area after a guardian's ----------------
    // (both pages as a guardian's fight leaves them, and on into the next area)
    for (const pg of [h, g]) await pg.eval("G.game.bossEngaged = true; G.Coop.fpOk = undefined; G.game.rewardPending = null; " + play);
    for (let to = area + 1, tries = 0; tries < 6; tries++, to++) {
      await h.eval(`G.game.area = ${to - 1}; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.Coop.go(${to}, 'combat'); 1`);
      await g.until(`G.game.area === ${to} && G.game.stage === 'combat' && G.Coop.fpOk !== undefined`, 90000);
      kind = await h.eval('G.game.objective.kind');
      if (kind === 'exterminate' || kind === 'hunt') break;
      for (const pg of [h, g]) await pg.eval('G.game.bossEngaged = true; G.Coop.fpOk = undefined; 1');
    }
    for (const pg of [h, g]) { await pg.running(undefined, 120000); await pg.eval('G.game.dev = { god: true, speed: 1, freeze: true }; ' + play); }
    await h.until('G.game.objective.wave >= 1', 20000);
    check(!(await g.eval('G.game.bossEngaged')) && !(await h.eval('G.game.bossEngaged')), 'after a guardian\'s area: no page holds its fight for still on');
    r = await waitSame(8000);
    check(r.ok && !/敵が現れる/.test(r.b), `after a guardian's area (${kind}): the guest's panel is the host's (host ${r.a} / guest ${r.b})`);
    await h.eval('{ const e = G.enemies.restLeft()[0]; if (e) { e.hp = 0; G.combat.killEnemy(e, { src: "bullet" }, 0); } } 1'); await sleep(600);
    r = await waitSame(8000);
    check(r.ok, `and it counts on as a foe falls (host ${r.a} / guest ${r.b})`);

    // ---------------- 7. no errors ----------------
    errs.push(...h.errs, ...g.errs);
    check(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | ').slice(0, 600));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nWAVE TEST FAILED (${fails.length})` : '\nWAVE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
