'use strict';
// The guide (js/guide.js, its card js/guidecard.js), alone: a fresh save goes into the hall of descent and the goals begin there by
// themselves, one card at a time; each goal is done by doing it (keys and the mouse as the game hears them), a mark on each line done; the
// class's goal marks the bench, and its screen's parts are taught on the card lent into the screen (the list and the button lit, then the
// details, then that it is changed here at any time), closed with or without a change; the
// goal of the screen's parts stops time, dims all but the part taught (the spotlight) and goes on with Enter / Space - a key that goes on
// does nothing in the game after, and the game is back as it was; a goal can be skipped (Backspace held, the card's button) and the whole
// guide stopped; what is done is kept, and a page loaded again goes on from there; the lift ends it, and the first area's fight hints
// follow (a stop on the task or the first foe, the clear, the gates); a save that has runs in it does not start it; the 手引き station
// starts it again and lists the controls; the setting turns it off. While it runs alone the door is shut to a friend (the shared game's
// rule, friends.js). The hall's stations and its row at the top right each get a note once. A phone: the same card in the left column, the
// phone's names, its buttons pressed. A shared hall: the guide hidden on both pages, the door open. SHOTS=<dir>: pictures of the way through.
//   (tests/coop/cdp.js makes every page's guide soft - no stops, no shut door - for the other tests: this one takes that away)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9993;
const SHOTS = process.env.SHOTS || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const HELP = `window.ABYSS_GUIDE_SOFT = 0;
    window.goTo = (x, z, yaw, pitch) => { const P = G.player, O = G.Lobby.LAYOUT.origin; P.pos.set(x + O.x, 0.001, z + O.z); P.vel.set(0, 0, 0); P.yaw = yaw || 0; P.pitch = pitch || -0.05; return 1; };
    window.play = () => { G.ui.clearScreen(); G.game.state = 'playing'; return 1; };
    window.kd = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, key: c, bubbles: true, cancelable: true }));
    window.ku = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c, key: c, bubbles: true, cancelable: true }));
    // ms of the game's own time, not the clock's: the game reads its input once a frame and moves its clock at most 0.05 s a frame
    // (game.js), and on a busy machine the frames can stop coming for a second or more while this page's timers still fire on time - a
    // key held for 200 ms of the clock could then be pressed and let go between two frames, and never seen held. Where the game's time
    // does not go on (a paused screen, time stood still by the guide), the clock's time
    window.wait = (ms) => new Promise((r) => { const t0 = G.game.time, w0 = performance.now(); const f = () => { const s = G.game.state, live = s === 'playing' || s === 'inv' || s === 'buff' || s === 'dead', w = performance.now() - w0; if ((live ? G.game.time - t0 >= ms / 1000 : w >= ms) || w > 60000) r(1); else setTimeout(f, 8); }; f(); });
    window.key = async (c, ms) => { kd(c); await wait(ms || 90); ku(c); await wait(60); return 1; };
    // the mouse as the game reads it (the page cannot hold the pointer headless)
    window.btn = async (b, ms) => { const I = G.input; I.mouse[b] = true; I.mpressed[b] = true; await wait(ms || 90); I.mouse[b] = false; I.mreleased[b] = true; await wait(60); return 1; };
    window.gs = () => G.Guide.state();
    window.card = () => { const c = document.getElementById('guide'); return c && c.classList.contains('on') ? c.textContent : ''; };
    window.noteTxt = () => { const x = document.querySelector('#guide.on .gd-x'); return x ? x.textContent : ''; };
    // the pages shown while time stands, gone through with Enter (n at most)
    window.drain = async (n) => { let k = 0; while (k < (n || 8) && G.Guide.state().hold && G.Guide.state().hold.stop) { kd('Enter'); await wait(40); ku('Enter'); await wait(250); k++; } return k; }; 1`;
  const shot = async (p, name) => { if (SHOTS) { await p.frames(4); await p.shot(path.join(SHOTS, name + '.png')); } };
  try {
    // (a PC's screen: the headless window's own page is 500x205, where the class screen cannot lay out - its foot over its figure pane)
    process.env.COOP_W = '1280'; process.env.COOP_H = '720';
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true; 1");
    await p.eval(HELP);
    // STALL=<0..1>: a busy machine made on purpose - each frame, with that chance, comes 0.2-1.2 s late while the page's timers go on
    // (as when the GPU is shared with other busy browsers)
    if (+process.env.STALL) await p.eval(`(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => (Math.random() < ${+process.env.STALL} ? setTimeout(() => raf(cb), 200 + Math.random() * 1000) : raf(cb)); return 1; })()`);

    // ---- a fresh save: in, and the first goal is up
    const f0 = await J("return { guide: G.save.data.guide || null, ask: G.save.data.settings.askTutorial };");
    check(!f0.guide && f0.ask !== false, 'a fresh save: nothing of the guide yet, the setting on ' + JSON.stringify(f0));
    await p.eval("document.getElementById('t-enter').click(); 1"); await sleep(400); await p.eval('play()');
    await p.gameFor(0.4);
    const e1 = await J("const c = document.getElementById('guide'), r = c && c.getBoundingClientRect(); return { s: gs(), card: card(), screens: document.querySelectorAll('#screens > *').length, state: G.game.state, lines: document.querySelectorAll('#guide .gd-p').length, keys: document.querySelectorAll('#guide .gd-p .gd-kc kbd, #guide .gd-p .gd-kc .gd-ms').length, parent: c && c.parentElement.id, r: r && [r.left, r.top, r.right, r.bottom].map(Math.round), fs: c ? parseFloat(getComputedStyle(c).fontSize) : 0, H: innerHeight };");
    check(e1.s.step === 'look' && /見回す/.test(e1.card) && e1.card.includes('1 / ' + e1.s.n), 'the first time in, the first goal is up by itself ' + JSON.stringify({ s: e1.s.step, c: e1.card.slice(0, 80) }));
    check(e1.screens === 0 && e1.state === 'playing', 'no question, nothing over the view: the game goes on');
    check(e1.lines === 2 && e1.keys >= 2, 'a line for each thing to do, its key drawn ' + JSON.stringify({ lines: e1.lines, keys: e1.keys }));
    check(e1.parent === 'hud' && e1.fs >= 14 && e1.r && e1.r[0] >= 0 && e1.r[3] <= e1.H, 'a PC: the card stands free over the HUD, readable ' + JSON.stringify(e1));
    // (where it stands: right of the crosshair and over the band, clear of the crosshair's middle)
    const e1b = await J("const r = document.getElementById('guide').getBoundingClientRect(), W = innerWidth, H = innerHeight; return { spot: G.GuideCard.spot(), aim: r.left > W / 2 + 20 || r.top > H / 2 + 40 || r.bottom < H / 2 - 40 || r.right < W / 2 - 20 };");
    check(e1b.aim, 'the card keeps off the crosshair ' + JSON.stringify(e1b));
    await shot(p, 'progress_guide_01_look');

    // ---- each goal, by doing it
    // (true once expr holds; false when s seconds of the game's own time go by first - its notes and goals keep the game's time - or two minutes of the clock)
    const untilG = async (expr, s) => {
      const t0 = await p.eval('G.game.time'), w0 = Date.now();
      while (Date.now() - w0 < 120000) {
        const [ok, t] = await J(`let v = false; try { v = !!(${expr}); } catch (e) { /* not yet */ } return [v, G.game.time];`);
        if (ok) return true;
        if (t - t0 > s) return false;
        await sleep(100);
      }
      return false;
    };
    const done = (id, ms) => untilG(`G.Guide.state().step !== '${id}'`, (ms || 15000) / 1000);
    const step = async (id, act, ms) => {
      const was = await p.eval('G.Guide.state().step');
      if (was !== id) { check(false, `the goal up is ${id} (it is ${was})`); return; }
      await p.eval(`(async () => { ${act} })()`);
      const ok = await done(id, ms);
      const s = await J('return G.Guide.state();');
      check(ok, `${id}: done by doing it ` + (ok ? '' : JSON.stringify(s.s ? Object.fromEntries(Object.entries(s.s).filter(([k, v]) => typeof v !== 'object')) : s)));
    };
    await step('look', "for (let i = 0; i < 30; i++) { G.player.yaw += 0.06; await wait(16); } kd('KeyW'); await wait(2600); ku('KeyW');");
    await p.gameFor(0.1);
    await shot(p, 'progress_guide_02_move');
    // (a line done: its mark, the others not yet)
    await p.eval("kd('KeyC'); 1"); await p.gameFor(0.3); await p.eval("ku('KeyC'); 1"); await p.gameFor(0.2);
    const mv = await J("return [...document.querySelectorAll('#guide .gd-p')].map((e) => e.classList.contains('ok'));");
    check(mv.length === 3 && mv[2] && !mv[1], 'a line done gets its mark, the rest wait ' + JSON.stringify(mv));
    await step('move', "kd('KeyW'); await key('ShiftLeft'); await wait(1600); ku('KeyW'); await key('Space'); await wait(700); await key('KeyC', 200);");

    // ---- the class: the bench marked, its screen opened, its parts taught on the card lent into the screen, closed: done
    const ovl = "const c = document.getElementById('guide').getBoundingClientRect(), hit = []; for (const sel of ['.cls-list', '.cls-detail', '#cls-go', '#cls-back']) { const e = document.querySelector('#screens ' + sel); if (!e) { hit.push('no ' + sel); continue; } const r = e.getBoundingClientRect(); if (r.left < c.right - 1 && r.right > c.left + 1 && r.top < c.bottom - 1 && r.bottom > c.top + 1) hit.push(sel); }";
    const litOf = "[...document.querySelectorAll('#screens .gd-lit')].map((e) => e.id || e.className.split(' ')[0])";
    await p.gameFor(0.3);
    const cb0 = await J("const m = document.getElementById('guide-mk'); return { s: gs().step, card: card(), mk: !!(m && m.classList.contains('on')), mtxt: m ? m.textContent : '' };");
    check(cb0.s === 'class' && /クラスの変更/.test(cb0.card) && /3 \/ \d+/.test(cb0.card) && cb0.mk && /クラス選びの台/.test(cb0.mtxt), 'the class: its goal up, the bench marked ' + JSON.stringify(cb0));
    await shot(p, 'progress_guide_02b_class_mark');
    const ab = await J("const s = G.Lobby.stations.find((q) => q.id === 'armory'), O = G.Lobby.LAYOUT.origin; return [s.pos.x - O.x, s.pos.z - O.z];");
    await p.eval(`goTo(${ab[0] + 2.2}, ${ab[1]}, Math.PI / 2)`); await p.gameFor(0.5);
    const cb1 = await J("return [...document.querySelectorAll('#guide .gd-p')].map((e) => e.classList.contains('ok'));");
    check(cb1.length === 2 && cb1[0] && !cb1[1], 'at the bench: the first line done, the screen not yet opened ' + JSON.stringify(cb1));
    // (the bench's note too, once)
    const an = await untilG("G.Guide.notes().seen.includes('h_armory')", 8);
    await untilG("G.Guide.notes().now === 'h_armory'", 15);
    const atx = await p.eval('noteTxt()');
    check(an && atx.includes('クラス選びの台'), 'near the bench: its note, once ' + atx);
    await shot(p, 'progress_guide_08_station_note');
    await p.eval("G.Lobby.open('armory'); 1");
    await p.until("!!document.querySelector('#screens .cls-model > #guide.on')", 8000).catch(() => {});
    const cb2 = await J(ovl + ` return { t: gs().tour, txt: card(), lit: ${litOf}, hit, state: G.game.state, w: Math.round(c.width) };`);
    check(cb2.t && cb2.t.i === 0 && /クラスの選択/.test(cb2.txt) && cb2.lit.includes('cls-list') && cb2.lit.includes('cls-go'), 'the screen opened: its first part taught on the card, the list and the button lit ' + JSON.stringify(cb2));
    check(!cb2.hit.length && cb2.w >= 200, 'the card in the figure pane: over none of the list, the details nor the buttons ' + JSON.stringify(cb2));
    await sleep(500); await shot(p, 'progress_guide_02c_class_screen');
    // (the screen still works under it: another class shown)
    await p.eval("[...document.querySelectorAll('#screens .cls-item')].find((b) => !b.classList.contains('on')).click(); 1"); await sleep(200);
    check(await p.eval("!!document.querySelector('#screens .cls-model > #guide.on') && document.querySelector('#screens .cls-list').classList.contains('gd-lit')"), 'another class picked in the list: the card and the light stay');
    await p.eval("document.querySelector('#guide button[data-a=\"next\"]').click(); 1"); await sleep(200);
    const cb3 = await J(`return { t: gs().tour, txt: card(), lit: ${litOf} };`);
    check(cb3.t && cb3.t.i === 1 && /固有効果/.test(cb3.txt) && /秘伝/.test(cb3.txt) && cb3.lit.join() === 'cls-detail', 'next: the details lit, what differs by class ' + JSON.stringify(cb3));
    await shot(p, 'progress_guide_02d_class_detail');
    await p.eval("document.querySelector('#guide button[data-a=\"next\"]').click(); 1"); await sleep(200);
    const cb4 = await J(`return { t: gs().tour, txt: card(), lit: ${litOf}, last: (document.querySelector('#guide button[data-a="next"]') || {}).textContent };`);
    check(cb4.t && cb4.t.i === 2 && /いつでも/.test(cb4.txt) && cb4.lit.join() === 'cls-back' && cb4.last === '閉じる', 'the last page: changed here at any time, the way out lit ' + JSON.stringify(cb4));
    await p.eval("document.querySelector('#guide button[data-a=\"next\"]').click(); 1"); await sleep(200);
    const cb5 = await J("return { t: gs().tour, step: gs().step, lent: !!document.querySelector('#screens #guide'), lit: document.querySelectorAll('#screens .gd-lit').length, on: !!document.querySelector('#guide.on'), parent: document.getElementById('guide').parentElement.id };");
    check(!cb5.t && cb5.step === 'class' && !cb5.lent && !cb5.lit && !cb5.on && cb5.parent === 'hud', 'the last page closed: the card back to the HUD, unseen while the screen is up, the goal not yet done ' + JSON.stringify(cb5));
    // (closed without a change: the class kept, the goal done)
    const cls0 = await p.eval('G.player.cls');
    await p.eval("document.querySelector('#cls-back').click(); 1"); await sleep(300); await p.eval('play()');
    const cdn = await done('class', 6000);
    check(cdn && (await p.eval('G.player.cls')) === cls0, 'closed: the goal done, the class as it was ' + JSON.stringify(await J('return { s: gs().step, cls: G.player.cls };')));

    // ---- the screen's parts: time stands, the part lit, a key goes on
    const h0ok = await p.until("!!(G.Guide.state().hold && G.Guide.state().hold.stop)", 8000).then(() => true).catch(() => false);
    const h0 = await J("const s = gs(), h = document.querySelector('#guide-iris .gi-hole'), r = h && h.getBoundingClientRect(), hp = document.getElementById('hp-wrap').getBoundingClientRect(); return { step: s.step, hold: s.hold, state: G.game.state, iris: !!document.querySelector('#guide-iris.on'), card: card(), hole: r && [r.left, r.top, r.right, r.bottom].map(Math.round), hp: [hp.left, hp.top, hp.right, hp.bottom].map(Math.round) };");
    check(h0ok && h0.step === 'hud' && h0.state === 'modal' && h0.iris && /HP/.test(h0.card), 'the screen\'s parts: time stands, all dimmed but the part taught ' + JSON.stringify(h0));
    check(!!h0.hole && h0.hole[0] <= h0.hp[0] && h0.hole[2] >= h0.hp[2] && h0.hole[1] <= h0.hp[1] && h0.hole[3] >= h0.hp[3], 'the spotlight\'s hole round the HP');
    await sleep(700); await shot(p, 'progress_guide_03_hud_hp');
    const t0 = await p.eval('G.game.time'); await sleep(500);
    check((await p.eval('G.game.time')) === t0, 'time stands while the page is up');
    // (Space goes on: no jump after)
    const y0 = await p.eval('G.player.pos.y');
    await p.eval("kd('Space'); 1"); await sleep(120);
    const h1 = await J("return { i: gs().hold ? gs().hold.i : -1, keys: !!G.input.keys.Space, pressed: !!G.input.pressed.Space };");
    check(h1.i === 1 && !h1.keys && !h1.pressed, 'Space: the next page, and the key is not left with the game ' + JSON.stringify(h1));
    await p.eval("ku('Space'); 1");
    await shot(p, 'progress_guide_04_hud_flask');
    const nh = await p.eval('drain(8)');
    await p.gameFor(0.4);
    const h2 = await J("return { s: gs(), state: G.game.state, iris: !!document.querySelector('#guide-iris.on'), vy: G.player.vel.y, y: G.player.pos.y };");
    check(nh >= 1 && !h2.s.hold && h2.state === 'playing' && !h2.iris && h2.s.step === 'range', 'the last page closed: the game goes on, the next goal ' + JSON.stringify({ n: nh, step: h2.s.step, state: h2.state }));
    check(Math.abs(h2.y - y0) < 0.2, 'no jump from the key that went on ' + (h2.y - y0).toFixed(2));
    await shot(p, 'progress_guide_05_range_mark');
    const rm = await J("const m = document.getElementById('guide-mk'); return { on: !!(m && m.classList.contains('on')), txt: m ? m.textContent : '' };");
    check(rm.on && /m/.test(rm.txt), 'a place to go: its mark with the distance ' + JSON.stringify(rm));
    await step('range', "goTo(19.2, -7, -Math.PI / 2, -0.05);");
    // (turned to the nearest standing target, 10 m off: straight down the lane stands the 60 m one, which the spread of a gun fired from
    // the hip hit or missed by luck in the burst below - the shooting goal was then left undone and every goal after it with it)
    await p.eval("(() => { const O = G.Lobby.LAYOUT.origin, d = G.Lobby.dummies().filter((t) => !t.mover).sort((a, b) => a.pos.x - b.pos.x)[0]; const dx = d.pos.x - (24 + O.x), dz = d.pos.z - (-7 + O.z); return goTo(24, -7, Math.atan2(-dx, -dz), -0.05); })()"); await p.gameFor(0.3);
    await shot(p, 'progress_guide_06_shoot');
    await step('shoot', "await btn(0, 600); await btn(2, 900); await key('KeyR');");
    await step('melee', "await key('Digit2'); await wait(400); await key('Digit3'); await wait(600); await btn(0, 120); await wait(500); kd('KeyR'); await wait(500); ku('KeyR');");
    await p.eval("key('Digit1')"); await p.gameFor(0.4);
    await shot(p, 'progress_guide_07_skill');
    // (the ultimate's flare is not taken up while the skill's throw still has the hands: ultimates.js flareKey)
    await step('skill', "await key('KeyX'); await wait(500); for (let i = 0; i < 40 && G.player.handsBlocked(); i++) await wait(100); await key('KeyQ'); await wait(700); await btn(0, 100); await wait(800);", 20000);
    // (the class's skill is one that is gathered: held and loosed, then held again and put away with the sights' button; ready again each time)
    await step('hold', "const free = async () => { for (let i = 0; i < 40 && (G.player.handsBlocked() || G.SkillCast.active()); i++) await wait(100); for (const s of G.player.skills) if (s) { s.cd = 0; if (s.maxCharges) s.charges = s.maxCharges; } }; await free(); kd('KeyX'); await wait(900); ku('KeyX'); await wait(500); await free(); kd('KeyX'); await wait(400); await btn(2, 90); ku('KeyX'); await wait(300);", 20000);
    // (the hall's guns now spend their rounds: the reload of the shooting goal can still be going - the hands are waited for, and the throw is tried again)
    await step('items', "for (let i = 0; i < 40 && (G.player.handsBlocked() || (G.player.weapon && G.player.weapon.reloading) || (G.GrenHold && G.GrenHold.active())); i++) await wait(100); for (let i = 0; i < 2; i++) { if (G.Guide.state().step !== 'items' || (G.Guide.state().s || {}).thrown) break; await key('KeyG'); await wait(400); await btn(0, 100); await wait(900); } for (const c of ['KeyG', 'Digit4', 'Digit5']) { if (G.Guide.state().step !== 'items') break; kd(c); await wait(600); ku(c); await wait(400); if (G.GrenHold && G.GrenHold.active()) await btn(0, 100); await wait(300); }", 20000);
    await p.eval("goTo(0, 2, 0, 0)"); await p.gameFor(0.3);
    await step('rope', "G.player.pitch = 1.2; kd('KeyF'); for (let i = 0; i < 40 && G.player.pos.y < 2.2; i++) await wait(80); await key('KeyC', 150); ku('KeyF'); G.player.pitch = 0; await wait(1200);", 20000);
    await step('bag', "await key('Tab'); await wait(600); const b = document.getElementById('iv-sort'); if (b) b.click(); await wait(400); await key('Tab'); play();");
    await p.eval('play()'); await p.gameFor(0.4);
    // ---- the door: shut to a friend while the guide runs alone (friends.js asks guide.js GD.closed)
    const dr = await J("const a = G.Coop && G.Coop.Friends ? G.Coop.Friends.admit({ n: 'テスト' }, { id: 'ABCDEFGH' }, true) : null; return { closed: G.Guide.closed(), a: a && a.no ? a.no : a && a.ok ? 'ok' : String(a) };");
    check(dr.closed && dr.a === 'guide', 'the guide under way alone: the door shut, a friend told why ' + JSON.stringify(dr));
    // ---- the stations: a short note the first time each is come near; the row at the top right once the goals are past the bag
    const hn = (id) => untilG(`G.Guide.notes().seen.includes('${id}')`, 8);
    check(await hn('h_bar'), 'the row at the top right: its note once the goals are past the bag ' + JSON.stringify(await J('return G.Guide.notes();')));
    await p.gameFor(5);
    // (the bench's note came with the class's goal)
    for (const [id, nm] of [['stele', '難易度の碑'], ['merit', '功績の台'], ['bell', 'フレンドの鐘']]) {
      const at = await J(`const s = G.Lobby.stations.find((q) => q.id === '${id}'), O = G.Lobby.LAYOUT.origin; return s ? [s.pos.x - O.x, s.pos.z - O.z] : null;`);
      if (!at) { check(false, `the station ${id} is there`); continue; }
      await p.eval(`goTo(${at[0]}, ${at[1] + 3})`); await p.eval(`(() => { const s = G.Lobby.stations.find((q) => q.id === '${id}'); G.player.pos.x = s.pos.x; G.player.pos.z = s.pos.z + 3; return 1; })()`);
      const ok = await hn('h_' + id);
      await untilG("G.Guide.notes().now === 'h_" + id + "'", 15);
      const txt = await p.eval('noteTxt()');
      check(ok && txt.includes(nm), `near the ${id}: its note, once ` + txt);
      await p.gameFor(0.5);
    }
    const hs = await J("return Object.keys(G.save.data.guide.seen).filter((k) => k.startsWith('h_'));");
    check(hs.length === 5, 'the hall\'s notes kept as seen ' + JSON.stringify(hs));
    check(await p.eval("G.Guide.state().step === 'lift' && G.game.state === 'playing'"), 'the notes do not touch the goals nor stop the game');
    await p.gameFor(0.3);
    await shot(p, 'progress_guide_09_lift');
    const l0 = await J('return { s: gs(), mk: !!document.querySelector("#guide-mk.on") };');
    check(l0.s.step === 'lift' && l0.mk, 'the last goal: the lift, and a mark points at it ' + JSON.stringify(l0));
    // (turned away from it: the mark at the screen's edge with an arrow)
    await p.eval("G.player.yaw += Math.PI; 1"); await p.gameFor(0.2);
    check(await p.eval("!!document.querySelector('#guide-mk.on.off')"), 'turned away: the mark at the edge, its arrow toward the lift');
    await shot(p, 'progress_guide_10_lift_arrow');

    // ---- kept: the page loaded again goes on from the lift
    await p.eval('G.save.write(); location.reload(); 1'); await sleep(1500);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted(); await p.eval(HELP);
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true; document.getElementById('t-enter').click(); 1"); await sleep(400); await p.eval('play()'); await p.gameFor(0.4);
    const r1 = await J('return gs();');
    check(r1.step === 'lift' && r1.done.length === 12, 'loaded again: on from where it was ' + JSON.stringify({ step: r1.step, n: r1.done.length }));

    // ---- the lift: the run starts, the hall's guide is over, the first area's hints follow
    const L = await J('const l = G.Lobby.LAYOUT.lift; return [l.x, l.z];');
    await p.eval(`goTo(${L[0]}, ${L[1]}, 0)`);
    await p.until('!!G.game.run && !G.game.run.lobby', 30000); await p.running(null, 90000); await p.eval('G.game.dev.god = true; play()');
    const r2 = await J('return { s: gs(), card: card() };');
    check(r2.s.end && r2.s.step === null && !/\d+ \/ \d+/.test(r2.card), 'down the lift: the hall\'s guide is over ' + JSON.stringify(r2.s));
    check(r2.s.fight && !(await p.eval('G.Guide.closed() === false')), 'the first area\'s hints are on, the door still shut');
    // the first stop of the fight: the task, or the first foe seen
    const fs1 = await untilG("!!(G.Guide.state().hold && G.Guide.state().hold.stop)", 25);
    const f1 = await J("const s = gs(); return { hold: s.hold, state: G.game.state, iris: !!document.querySelector('#guide-iris.on'), card: card() };");
    check(fs1 && f1.state === 'modal' && f1.iris && (f1.hold.id === 'objective' || f1.hold.id === 'foe'), 'the first area: a stop on the task or the first foe, the rest dimmed ' + JSON.stringify(f1));
    // (unhurt until this first stop: on a slow machine a foe out of sight could hit hard enough for the flask's stop to come first)
    await p.eval('G.game.dev.god = false; 1');
    await sleep(600); await shot(p, 'progress_guide_11_fight_stop');
    await p.eval('drain(4)'); await p.gameFor(0.3);
    check((await p.eval('G.game.state')) === 'playing', 'gone on: the fight goes on');
    // a chest set before you: its note once
    await p.eval("(() => { const P = G.player, f = P.forward().setY(0).normalize(); const x = P.pos.x + f.x * 2.5, z = P.pos.z + f.z * 2.5; G.Props.chest(G.world, x, z, G.world.floorBelow(x, P.pos.y + 1, z), 0, 0); G.world.flushDeferred(); return 1; })()");
    await untilG("G.Guide.notes().seen.includes('loot') || !!(G.Guide.state().hold && G.Guide.state().hold.stop)", 15);
    await p.eval('drain(4)'); await untilG("G.Guide.notes().seen.includes('loot')", 15);
    const n2 = await J('return G.Guide.notes();');
    check(n2.seen.includes('loot'), 'a chest near: its note ' + JSON.stringify(n2));
    await shot(p, 'progress_guide_12_note');
    // a low magazine: the hint to reload, gone once reloaded
    await p.eval("(() => { const w = G.player.weapon; if (w) w.mag = 1; return 1; })()");
    const rl = await untilG("G.Guide.state().hint === 'f_reload' || G.save.data.guide.seen.f_reload", 20);
    check(rl, 'a low magazine: the hint to reload ' + JSON.stringify(await J('return { h: gs().hint, seen: Object.keys(G.save.data.guide.seen) };')));
    await shot(p, 'progress_guide_13_hint_reload');
    await p.eval('drain(4)'); await p.eval("key('KeyR')");
    check(await untilG("G.Guide.state().hint !== 'f_reload'", 6), 'reloaded: the hint goes');
    // the area cleared: the clear's hint, then the gates' stop (each once); what the fallen carried comes in (its note)
    await p.eval("G.Haul.owed.push({ it: G.Inv.make('valuable', G.VALUABLES[0].id, 1), at: G.player.pos.clone() }); 1");
    await p.eval("G.enemies.list.forEach((e) => { if (e.alive && !e.isTarget) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear' }, 0); } }); G.game.objective && (G.game.objective.wave = G.game.objective.waves ? G.game.objective.waves.length : 0); 1");
    await p.eval('drain(4)');
    await untilG('G.game.areaCleared', 30);
    await untilG("G.save.data.guide.seen.f_clear", 15);
    // (the boon: chosen)
    await untilG("!!document.querySelector('#screens .card')", 15);
    await p.eval("(() => { const c = document.querySelector('#screens .card'); if (c) c.click(); return 1; })()"); await sleep(600);
    await p.eval("(() => { const b = document.querySelector('#screens .btn.primary, #screens #b-ok'); if (b) b.click(); return 1; })()"); await sleep(300);
    await p.eval('play()');
    // (the gates: in view - brought within 20 m of the nearest open one (a wide field's gates lie farther than the stop looks: guide.js
    // gateNear) and turned to it)
    await p.eval("(() => { const P = G.player, xs = (G.world.exits || []).filter((e) => e.open).sort((a, b) => Math.hypot(P.pos.x - a.x, P.pos.z - a.z) - Math.hypot(P.pos.x - b.x, P.pos.z - b.z)), x = xs[0]; if (!x) return 0; const d = Math.hypot(P.pos.x - x.x, P.pos.z - x.z); if (d > 20) { const k = 20 / d, nx = x.x + (P.pos.x - x.x) * k, nz = x.z + (P.pos.z - x.z) * k, y = G.world.floorBelow(nx, P.pos.y + 3, nz); if (y > -50) { P.pos.set(nx, y + 0.001, nz); P.vel.set(0, 0, 0); } } return 1; })()"); await p.frames(6); // (frames, not the game's time: a gate already in view stops time at once)
    await p.eval("(() => { const x = (G.world.exits || []).filter((e) => e.open).sort((a, b) => Math.hypot(G.player.pos.x - a.x, G.player.pos.z - a.z) - Math.hypot(G.player.pos.x - b.x, G.player.pos.z - b.z))[0]; if (!x) return 0; const P = G.player; P.yaw = Math.atan2(-(x.x - P.pos.x), -(x.z - P.pos.z)); P.pitch = 0.05; return 1; })()");
    await untilG("G.save.data.guide.seen.f_gate", 20);
    const g3 = await J("const P = G.player, xs = (G.world.exits || []).filter((e) => e && e.open); return { seen: Object.keys(G.save.data.guide.seen), hold: gs().hold, state: G.game.state, rp: !!G.game.rewardPending, scr: document.querySelectorAll('#screens > *').length, open: xs.length, d: xs.map((x) => Math.round(Math.hypot(P.pos.x - x.x, P.pos.z - x.z))) };");
    check(g3.seen.includes('f_clear') && g3.seen.includes('f_gate'), 'the area cleared: the clear\'s hint and the gates\' ' + JSON.stringify(g3));
    if (g3.hold && g3.hold.stop) { await sleep(600); await shot(p, 'progress_guide_14_gate_stop'); }
    await p.eval('drain(4)');
    await untilG("G.Guide.notes().seen.includes('haul_in')", 20);
    check(await p.eval("G.Guide.notes().seen.includes('haul_in')"), 'the area cleared: the note on what came into the bag');
    const n3b = await J("const n = G.Guide.notes(), all = n.queue.concat(n.now ? [n.now] : []); return all.filter((q, i) => all.indexOf(q) !== i);");
    check(!n3b.length, 'a note met is not queued twice ' + JSON.stringify(n3b));

    // ---- back in the hall: the guide stays over; the station starts it again
    await p.eval("G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter(); play()"); await p.gameFor(0.4);
    check(!/\d+ \/ \d+/.test(await p.eval('card()')), 'back in the hall after the lift: no goal card');
    await p.eval("G.Lobby.open('training'); 1"); await sleep(300);
    const m1 = await J("return [...document.querySelectorAll('#screens .hs-opt')].map((c) => c.textContent.trim().slice(0, 14));");
    check(m1.some((t) => /最初から/.test(t)) && m1.some((t) => /操作の一覧/.test(t)), 'the 手引き station: again from the start, the list of controls ' + JSON.stringify(m1));
    const m1h = await J("const h = document.querySelector('#screens h2.hs-h'), b = document.querySelector('#screens #hs-back'); return { svg: !!(h && h.querySelector('svg')), word: b ? b.textContent.trim() : '', esc: !!(b && b.hasAttribute('data-esc')), emoji: /[\\u{1F300}-\\u{1FAFF}\\u2600-\\u27BF]/u.test(document.getElementById('screens').textContent) };");
    check(m1h.svg && /閉じる/.test(m1h.word) && m1h.esc && !m1h.emoji, 'its screen in the hall\'s manner: the line drawing in the heading, one 閉じる at the foot (Esc), no emoji ' + JSON.stringify(m1h));
    await shot(p, 'progress_guide_15_station_menu');
    await p.eval("[...document.querySelectorAll('#screens .hs-opt')].find((c) => /操作の一覧/.test(c.textContent)).click(); 1"); await sleep(250);
    await p.eval("[...document.querySelectorAll('#screens .hs-opt')].find((c) => /動く/.test(c.textContent)).click(); 1"); await sleep(250);
    const m2 = await p.eval("document.getElementById('screens').textContent");
    check(/グラップル/.test(m2) && /パイルドライバー/.test(m2), 'a page of the list: what each thing does');
    check(/戻る/.test(await p.eval("document.querySelector('#screens #hs-back').textContent")), 'a page: its button goes 戻る (back to the list)');
    await p.eval("G.Lobby.closeUI(); G.Lobby.open('training'); 1"); await sleep(250);
    // (the station's menu waited for: drawn a moment late on a busy machine, its option was looked for before it was there)
    await p.until("[...document.querySelectorAll('#screens .hs-opt')].some((c) => /最初から/.test(c.textContent))", 8000).catch(() => {});
    await p.eval("[...document.querySelectorAll('#screens .hs-opt')].find((c) => /最初から/.test(c.textContent)).click(); play()"); await p.gameFor(0.4);
    const g1 = await J('return { s: gs(), seen: Object.keys(G.save.data.guide.seen).length, fight: G.save.data.guide.fight };');
    check(g1.s.step === 'look' && !g1.s.end && g1.seen === 0 && g1.fight === false, 'again from the start: the first goal, the notes and the fight\'s hints forgotten ' + JSON.stringify(g1));

    // ---- skipped: Backspace held, the card's button
    await p.eval("kd('Backspace')"); await p.gameFor(1.2);
    const kb = await J("const a = document.activeElement; return { ae: a ? a.tagName + '#' + a.id : '', state: G.game.state, bk: !!G.input.keys.Backspace, hold: gs().hold, lobby: !!(G.Lobby && G.Lobby.active), scr: document.querySelectorAll('#screens > *').length };");
    await p.eval("ku('Backspace')");
    const k1 = await J('return gs();');
    check(k1.step === 'move' && k1.done.includes('look'), 'Backspace held: that goal skipped ' + k1.step + ' ' + JSON.stringify(kb));
    await p.eval("kd('AltLeft'); 1"); await p.frames(3);
    const k2 = await J("const b = document.querySelector('#guide button[data-a=\"skip\"]'); return { vis: !!b && getComputedStyle(b).display !== 'none' };");
    check(k2.vis, 'Alt held: the card\'s buttons can be pressed');
    await shot(p, 'progress_guide_16_alt_buttons');
    // (Alt let go: the lock is asked for again, and headless, where it is never given, "click to resume" comes up after a moment)
    await p.eval("document.querySelector('#guide button[data-a=\"skip\"]').click(); ku('AltLeft'); 1"); await sleep(700); await p.eval('play()'); await p.gameFor(0.2);
    check((await p.eval('gs().step')) === 'class', 'the card\'s 飛ばす: the next goal (the class) ' + (await p.eval('gs().step')));
    // ---- the setting off: nothing shows
    await p.eval("G.save.data.settings.askTutorial = false; 1"); await p.gameFor(0.3);
    check(!(await p.eval('card()')), 'the setting 案内を出す off: no card');
    await p.eval("G.save.data.settings.askTutorial = true; 1"); await p.gameFor(0.3);
    check(!!(await p.eval('card()')), 'on again: the card is back where it was');
    // ---- stopped altogether: the door open again
    await p.eval("kd('AltLeft'); 1"); await p.frames(2);
    await p.eval("document.querySelector('#guide button[data-a=\"quit\"]').click(); ku('AltLeft'); 1"); await sleep(700); await p.eval('play()'); await p.gameFor(0.3);
    const q1 = await J('return { s: gs(), card: card(), closed: G.Guide.closed() };');
    check(q1.s.end && !/\d+ \/ \d+/.test(q1.card) && !q1.closed, '案内をやめる: over, no card, the door open ' + JSON.stringify(q1.s.step));
    // ---- a save part-way through from before the class's goal: that goal comes next, then on from where it was
    await p.eval("G.Guide.clear(); G.save.data.guide.hall = { done: ['look', 'move', 'hud', 'range', 'shoot'], end: false }; play(); 1"); await p.gameFor(0.3);
    const v1 = await J('return gs();');
    check(v1.step === 'class' && !v1.end, 'a save part-way through from before: the class\'s goal next ' + JSON.stringify({ step: v1.step, end: v1.end }));
    await p.eval('G.Guide.skip(); 1'); await p.gameFor(0.2);
    check((await p.eval('gs().step')) === 'melee', 'skipped: on from where it was (the melee weapon)');
    await p.eval('G.Guide.quit(); 1');

    // ---- a save with runs in it: nothing starts by itself; an old "never ask" save: the setting is off
    await p.eval("(() => { const d = G.save.data; delete d.guide; d.records.runs = 3; G.save.write(); G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter(); play(); return 1; })()"); await p.gameFor(0.4);
    const o1 = await J('return { s: gs(), card: card(), quiet: G.save.data.guide.quiet, fight: G.save.data.guide.fight };');
    check(o1.s.end && !o1.card && o1.quiet && o1.fight, 'a save that has been played: the guide does not start, the notes and hints stay quiet ' + JSON.stringify(o1.s));
    check(await p.eval("(() => { G.save.data.settings.askTutorial = false; return !G.Guide.on(); })()"), 'an old 今後は聞かない (askTutorial false): the guide is off');
    await p.eval("G.save.data.settings.askTutorial = true; 1");
    // the settings screen calls it 案内を出す
    await p.eval("G.ui.settings(() => {}); 1"); await sleep(200);
    check(/案内を出す/.test(await p.eval("document.getElementById('screens').textContent")), 'the settings: 案内を出す');
    await p.eval("G.ui.clearScreen(); 1");
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 600));

    // ---- a phone: the same card in the phone's words, over health, its buttons pressed by a finger
    process.env.COOP_W = '844'; process.env.COOP_H = '390';
    const m = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
    const MJ = async (expr) => JSON.parse(await m.eval(`JSON.stringify((() => { ${expr} })())`));
    await m.until("window.G && G.game && G.game.state === 'title'", 90000); await m.booted();
    await m.eval("localStorage.removeItem('abyssal_descent_save_v1'); location.reload(); 1"); await sleep(1500);
    await m.until("window.G && G.game && G.game.state === 'title'", 90000); await m.booted(); await m.eval(HELP);
    await m.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true; G.Lobby.enter(); play()"); await m.gameFor(0.5);
    const p1 = await MJ("const b = document.querySelector('#guide button[data-a=\"skip\"]'); const r = b && b.getBoundingClientRect(), c = document.getElementById('guide'); return { s: gs().step, card: card(), parent: c && c.parentElement.id, btn: !!r && r.width > 0 && getComputedStyle(b).display !== 'none', w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0 };");
    check(p1.s === 'look' && /右側をドラッグ/.test(p1.card) && /左のスティック/.test(p1.card) && !/WASD|マウス/.test(p1.card) && p1.parent === 'hud', 'a phone: the goal in the phone\'s words, free over the HUD ' + JSON.stringify({ c: p1.card.slice(0, 90), parent: p1.parent }));
    check(p1.btn && p1.h >= 40 && p1.w >= 48, 'a phone: the card has buttons a finger can press ' + JSON.stringify(p1));
    // (it lies over none of the phone's buttons)
    const p1b = await MJ("const c = document.getElementById('guide').getBoundingClientRect(), hit = []; for (const b of document.querySelectorAll('#m-btns .mb')) { const r = b.getBoundingClientRect(); if (!r.width || getComputedStyle(b).display === 'none') continue; if (r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top) hit.push(b.dataset.id || b.className); } return hit;");
    check(!p1b.length, 'a phone: the card over none of the buttons ' + JSON.stringify(p1b));
    if (SHOTS) { await m.frames(4); await m.shot(path.join(SHOTS, 'progress_guide_17_phone.png')); }
    await m.eval("document.querySelector('#guide button[data-a=\"skip\"]').click(); 1"); await m.gameFor(0.3);
    const p2 = await MJ("return { s: gs().step, card: card() };");
    check(p2.s === 'move' && /ジャンプ/.test(p2.card), 'a phone: 飛ばす pressed, the next goal names the jump button ' + p2.card.slice(0, 90));
    if (SHOTS) { await m.frames(4); await m.shot(path.join(SHOTS, 'progress_guide_18_phone_move.png')); }
    // the class's goal on a phone: in the left column, then on the card lent into the class screen; 飛ばす there
    await m.eval("G.Guide.skip(); 1"); await m.gameFor(0.3);
    const pc0 = await MJ("return { s: gs().step, card: card(), parent: document.getElementById('guide').parentElement.id };");
    check(pc0.s === 'class' && /タップでクラス画面を開く/.test(pc0.card) && pc0.parent === 'hud', 'a phone: the class\'s goal there too ' + JSON.stringify({ s: pc0.s, c: pc0.card.slice(0, 80), parent: pc0.parent }));
    await m.eval("G.Lobby.open('armory'); 1");
    await m.until("!!document.querySelector('#screens .cls-model > #guide.on')", 8000).catch(() => {});
    const pc1 = await MJ(ovl + " const b = document.querySelector('#guide button[data-a=\"next\"]'), br = b && b.getBoundingClientRect(); return { t: gs().tour, hit, btn: br ? [Math.round(br.width), Math.round(br.height)] : null };");
    check(pc1.t && pc1.t.i === 0 && !pc1.hit.length && pc1.btn && pc1.btn[1] >= 36, 'a phone: the screen\'s parts on the card in the figure pane, over none of the list or the buttons ' + JSON.stringify(pc1));
    if (SHOTS) { await m.frames(4); await sleep(500); await m.shot(path.join(SHOTS, 'progress_guide_18b_phone_class.png')); }
    await m.eval("document.querySelector('#guide button[data-a=\"skip\"]').click(); 1"); await sleep(200);
    const pc2 = await MJ("return { s: gs().step, t: gs().tour, lent: !!document.querySelector('#screens #guide'), lit: document.querySelectorAll('#screens .gd-lit').length, parent: document.getElementById('guide').parentElement.id, scr: !!document.querySelector('#screens .cls-wrap') };");
    check(pc2.s === 'hud' && !pc2.t && !pc2.lent && !pc2.lit && pc2.parent === 'hud' && pc2.scr, 'a phone: 飛ばす on the screen - the goal skipped, the card back in its place, the screen still up ' + JSON.stringify(pc2));
    await m.eval("G.Lobby.closeUI(); play(); 1");
    // the screen's parts on a phone: a tap goes on
    await m.until("!!(G.Guide.state().hold && G.Guide.state().hold.stop)", 6000).catch(() => {});
    const p3 = await MJ("return { hold: gs().hold, state: G.game.state, iris: !!document.querySelector('#guide-iris.on') };");
    check(!!p3.hold && p3.state === 'modal' && p3.iris, 'a phone: the screen\'s parts stop time too ' + JSON.stringify(p3));
    if (SHOTS) { await m.frames(4); await sleep(600); await m.shot(path.join(SHOTS, 'progress_guide_19_phone_hud.png')); }
    await m.eval("document.getElementById('guide-iris').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 400, clientY: 200 })); 1"); await sleep(200);
    check((await m.eval("gs().hold ? gs().hold.i : -1")) === 1, 'a phone: a tap goes on to the next page');
    await m.eval('drain(8)'); await m.gameFor(0.2);
    check(!m.errs.length, 'no errors on the phone ' + m.errs.slice(0, 3).join(' | ').slice(0, 600));

    // ---- a shared hall: the guide is for one alone - hidden on both pages, the door open
    await m.eval("localStorage.removeItem('abyssal_descent_save_v1'); 1"); m.close();
    process.env.COOP_W = '1280'; process.env.COOP_H = '720';
    const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', code = 'G' + Array.from({ length: 6 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
    const room = async (q) => {
      const x = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1&${q}`);
      await x.until('window.G && G.Coop && G.Lobby && G.Lobby.active && G.game.stage === "lobby"', 150000);
      await x.booted(); await x.eval(HELP); await x.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true; play(); G.Guide.restart(); 1");
      return x;
    };
    const h = await room(`room=${code}&host=1&name=ホスト`);
    await h.until("G.Coop.role === 'host' && G.Coop._inRoom", 30000).catch(() => {});
    const g = await room(`join=${code}`);
    await g.until("G.Coop.role === 'guest' && G.Coop._inRoom", 60000).catch(() => {});
    await h.until('G.Coop.players.size === 2', 15000).catch(() => {});
    await h.eval('play(); 1'); await g.eval('play(); 1'); await h.gameFor(0.6);
    const c0 = await Promise.all([h, g].map((x) => x.eval("JSON.stringify({ tog: G.Guide.together(), card: !!document.querySelector('#guide.on'), txt: (document.querySelector('#guide.on') || {}).textContent, kind: G.GuideCard.kind(), gs: G.Guide.state().step, closed: G.Guide.closed(), state: G.game.state, end: G.Guide.state().end })").then(JSON.parse)));
    check(c0.every((c) => c.tog && !c.card && !c.closed && c.state === 'playing' && !c.end), 'a shared hall: the guide hidden on both pages, kept for later, the game going on, the door open ' + JSON.stringify(c0));
    if (SHOTS) { await g.frames(4); await g.shot(path.join(SHOTS, 'progress_guide_20_coop_guest.png')); }
    check(!h.errs.length && !g.errs.length, 'no errors in the shared hall ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 600));
    h.close(); g.close();
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL OK');
  process.exit(fails.length ? 1 : 0);
})();
