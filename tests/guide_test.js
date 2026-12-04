'use strict';
// The guide (js/guide.js), alone: a fresh save goes into the hall of descent and the goals begin there by themselves, one card at a time;
// each goal is done by doing it (keys and the mouse as the game hears them); a goal can be skipped (Backspace held, the card's button) and
// the whole guide stopped; what is done is kept, and a page loaded again goes on from there; the lift ends it; a save that has runs in
// it does not start it; the 手引き station starts it again and lists the controls; the setting turns it off, and an old "never ask" save
// has it off. The hall's stations and its row at the top right each get a note once. In the first run, each note comes once, by itself,
// and does not stop the game. A phone: the same card, the phone's names, its buttons pressed. A shared hall: the host and a guest each
// have their own guide, neither moved nor stopped by the other. SHOTS=<dir>: pictures of the way through.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9993;
const SHOTS = process.env.SHOTS || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const HELP = `window.goTo = (x, z, yaw, pitch) => { const P = G.player, O = G.Lobby.LAYOUT.origin; P.pos.set(x + O.x, 0.001, z + O.z); P.vel.set(0, 0, 0); P.yaw = yaw || 0; P.pitch = pitch || -0.05; return 1; };
    window.play = () => { G.ui.clearScreen(); G.game.state = 'playing'; return 1; };
    window.kd = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, key: c, bubbles: true, cancelable: true }));
    window.ku = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c, key: c, bubbles: true, cancelable: true }));
    // ms of the game's own time, not the clock's: the game reads its input once a frame and moves its clock at most 0.05 s a frame
    // (game.js), and on a busy machine the frames can stop coming for a second or more while this page's timers still fire on time - a
    // key held for 200 ms of the clock could then be pressed and let go between two frames, and never seen held. Where the game's time
    // does not go on (a paused screen), the clock's time
    window.wait = (ms) => new Promise((r) => { const t0 = G.game.time, w0 = performance.now(); const f = () => { const s = G.game.state, live = s === 'playing' || s === 'inv' || s === 'buff' || s === 'dead', w = performance.now() - w0; if ((live ? G.game.time - t0 >= ms / 1000 : w >= ms) || w > 60000) r(1); else setTimeout(f, 8); }; f(); });
    window.key = async (c, ms) => { kd(c); await wait(ms || 90); ku(c); await wait(60); return 1; };
    // the mouse as the game reads it (the page cannot hold the pointer headless)
    window.btn = async (b, ms) => { const I = G.input; I.mouse[b] = true; I.mpressed[b] = true; await wait(ms || 90); I.mouse[b] = false; I.mreleased[b] = true; await wait(60); return 1; };
    window.gs = () => G.Guide.state();
    window.card = () => { const c = document.getElementById('guide'); return c && c.classList.contains('on') ? c.textContent : ''; }; 1`;
  const shot = async (p, name) => { if (SHOTS) { await p.frames(4); await p.shot(path.join(SHOTS, name + '.png')); } };
  try {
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
    const e1 = await J("return { s: gs(), card: card(), screens: document.querySelectorAll('#screens > *').length, state: G.game.state };");
    check(e1.s.step === 'look' && /見回す/.test(e1.card) && /1 \/ 10/.test(e1.card), 'the first time in, the first goal is up by itself ' + JSON.stringify({ s: e1.s.step, c: e1.card.slice(0, 80) }));
    check(e1.screens === 0 && e1.state === 'playing', 'no question, nothing over the view: the game goes on');
    await shot(p, 'progress_guide_01_look');

    // ---- each goal, by doing it
    // (the goal over within ms of the game's own time - a goal is done 0.9 s of the game's time after its last part - or two minutes of the clock)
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
    await step('move', "kd('KeyW'); await key('ShiftLeft'); await wait(1600); ku('KeyW'); await key('Space'); await wait(700); await key('KeyC', 200);");
    await p.gameFor(0.3);
    await shot(p, 'progress_guide_03_range_mark');
    await step('range', "goTo(19.2, -7, -Math.PI / 2, -0.05);");
    // (turned to the nearest standing target, 10 m off: straight down the lane stands the 60 m one, which the spread of a gun fired from
    // the hip hit or missed by luck in the burst below - the shooting goal was then left undone and every goal after it with it)
    await p.eval("(() => { const O = G.Lobby.LAYOUT.origin, d = G.Lobby.dummies().filter((t) => !t.mover).sort((a, b) => a.pos.x - b.pos.x)[0]; const dx = d.pos.x - (24 + O.x), dz = d.pos.z - (-7 + O.z); return goTo(24, -7, Math.atan2(-dx, -dz), -0.05); })()"); await p.gameFor(0.3);
    await shot(p, 'progress_guide_04_shoot');
    await step('shoot', "await btn(0, 600); await btn(2, 900); await key('KeyR');");
    await step('melee', "await key('Digit2'); await wait(400); await key('Digit3'); await wait(600); await btn(0, 120); await wait(500); kd('KeyR'); await wait(500); ku('KeyR');");
    await p.eval("key('Digit1')"); await p.gameFor(0.4);
    await shot(p, 'progress_guide_05_skill');
    // (the ultimate's flare is not taken up while the skill's throw still has the hands: ultimates.js flareKey)
    await step('skill', "await key('KeyX'); await wait(500); for (let i = 0; i < 40 && G.player.handsBlocked(); i++) await wait(100); await key('KeyQ'); await wait(700); await btn(0, 100); await wait(800);", 20000);
    // (the hall's guns now spend their rounds: the reload of the shooting goal can still be going - the hands are waited for, and the throw is tried again)
    await step('items', "for (let i = 0; i < 40 && (G.player.handsBlocked() || (G.player.weapon && G.player.weapon.reloading) || (G.GrenHold && G.GrenHold.active())); i++) await wait(100); for (let i = 0; i < 2; i++) { if (G.Guide.state().step !== 'items' || (G.Guide.state().s || {}).thrown) break; await key('KeyG'); await wait(400); await btn(0, 100); await wait(900); } for (const c of ['KeyG', 'Digit4', 'Digit5']) { if (G.Guide.state().step !== 'items') break; kd(c); await wait(600); ku(c); await wait(400); if (G.GrenHold && G.GrenHold.active()) await btn(0, 100); await wait(300); }", 20000);
    await p.eval("goTo(0, 2, 0, 0)"); await p.gameFor(0.3);
    await shot(p, 'progress_guide_06_rope');
    await step('rope', "G.player.pitch = 1.2; kd('KeyF'); for (let i = 0; i < 40 && G.player.pos.y < 2.2; i++) await wait(80); await key('KeyC', 150); ku('KeyF'); G.player.pitch = 0; await wait(1200);", 20000);
    await step('bag', "await key('Tab'); await wait(600); const b = document.getElementById('iv-sort'); if (b) b.click(); await wait(400); await key('Tab'); play();");
    await p.eval('play()'); await p.gameFor(0.4);
    // ---- the stations: a short note the first time each is come near; the row at the top right once the goals are past the bag
    const hn = (id) => untilG(`G.Guide.notes().seen.includes('${id}')`, 8);
    check(await hn('h_bar'), 'the row at the top right: its note once the goals are past the bag ' + JSON.stringify(await J('return G.Guide.notes();')));
    await p.gameFor(5);
    for (const [id, nm] of [['armory', 'クラス選びの台'], ['stele', '難易度の碑'], ['merit', '功績の台'], ['bell', 'フレンドの鐘']]) {
      const at = await J(`const s = G.Lobby.stations.find((q) => q.id === '${id}'), O = G.Lobby.LAYOUT.origin; return s ? [s.pos.x - O.x, s.pos.z - O.z] : null;`);
      if (!at) { check(false, `the station ${id} is there`); continue; }
      await p.eval(`goTo(${at[0]}, ${at[1] + 3})`); await p.eval(`(() => { const s = G.Lobby.stations.find((q) => q.id === '${id}'); G.player.pos.x = s.pos.x; G.player.pos.z = s.pos.z + 3; return 1; })()`);
      const ok = await hn('h_' + id);
      await untilG("G.Guide.notes().now === 'h_" + id + "'", 15);
      const txt = await p.eval("(document.querySelector('#guide-note.on') || {}).textContent || ''");
      check(ok && txt.includes(nm), `near the ${id}: its note, once ` + txt);
      if (id === 'armory') await shot(p, 'progress_guide_07_station_note');
      await p.gameFor(0.5);
    }
    const hs = await J("return Object.keys(G.save.data.guide.seen).filter((k) => k.startsWith('h_'));");
    check(hs.length === 5, 'the hall\'s notes kept as seen ' + JSON.stringify(hs));
    check(await p.eval("G.Guide.state().step === 'lift' && G.game.state === 'playing'"), 'the notes do not touch the goals nor stop the game');
    await p.gameFor(0.3);
    await shot(p, 'progress_guide_09_lift');
    const l0 = await J('return { s: gs(), mk: !!document.querySelector("#guide-mk.on") };');
    check(l0.s.step === 'lift' && l0.mk, 'the last goal: the lift, and a mark points at it ' + JSON.stringify(l0));

    // ---- kept: the page loaded again goes on from the lift
    await p.eval('G.save.write(); location.reload(); 1'); await sleep(1500);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted(); await p.eval(HELP);
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true; document.getElementById('t-enter').click(); 1"); await sleep(400); await p.eval('play()'); await p.gameFor(0.4);
    const r1 = await J('return gs();');
    check(r1.step === 'lift' && r1.done.length === 9, 'loaded again: on from where it was ' + JSON.stringify({ step: r1.step, n: r1.done.length }));

    // ---- the lift: the run starts, and the hall's guide is over
    const L = await J('const l = G.Lobby.LAYOUT.lift; return [l.x, l.z];');
    await p.eval(`goTo(${L[0]}, ${L[1]}, 0)`);
    await p.until('!!G.game.run && !G.game.run.lobby', 30000); await p.running(null, 90000); await p.eval('play()');
    const r2 = await J('return { s: gs(), card: card() };');
    check(r2.s.end && r2.s.step === null && !r2.card, 'down the lift: the hall\'s guide is over, no card in the run ' + JSON.stringify(r2.s));

    // ---- the first run's notes: one at a time, by themselves, the game going on
    await untilG("G.Guide.notes().now === 'area' || G.Guide.notes().seen.includes('area')", 20);
    const n1 = await J("return { n: G.Guide.notes(), state: G.game.state, txt: (document.getElementById('guide-note') || {}).textContent || '', on: !!document.querySelector('#guide-note.on') };");
    check(n1.n.seen.includes('area') && n1.state === 'playing', 'in the first area: the note on the objective, the game going on ' + JSON.stringify(n1));
    await shot(p, 'progress_guide_10_note');
    // a chest set before you, and a foe with a shield: each says its note once
    await p.eval("(() => { const P = G.player, f = P.forward().setY(0).normalize(); const x = P.pos.x + f.x * 2.5, z = P.pos.z + f.z * 2.5; G.Props.chest(G.world, x, z, G.world.floorBelow(x, P.pos.y + 1, z), 0, 0); G.world.flushDeferred(); return 1; })()");
    await untilG("G.Guide.notes().seen.includes('loot')", 15);
    const n2 = await J('return G.Guide.notes();');
    check(n2.seen.includes('loot'), 'a chest near: its note ' + JSON.stringify(n2));
    const cnt = await J("return Object.keys(G.save.data.guide.seen).length;");
    await p.gameFor(2);
    const cnt2 = await J("return Object.keys(G.save.data.guide.seen).length;");
    check(cnt2 >= cnt, 'notes are kept as seen');
    // the area cleared: the boon's note, then the gates' (each once); what the fallen carried comes in (its note)
    await p.eval("G.Haul.owed.push({ it: G.Inv.make('valuable', G.VALUABLES[0].id, 1), at: G.player.pos.clone() }); 1");
    await p.eval("G.enemies.list.forEach((e) => { if (e.alive && !e.isTarget) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear' }, 0); } }); G.game.objective && (G.game.objective.wave = G.game.objective.waves ? G.game.objective.waves.length : 0); 1");
    await untilG('G.game.areaCleared', 30);
    await untilG("G.Guide.notes().seen.includes('clear')", 15);
    // (the boon: chosen)
    await untilG("!!document.querySelector('#screens .card')", 15);
    await p.eval("(() => { const c = document.querySelector('#screens .card'); if (c) c.click(); return 1; })()"); await sleep(600);
    await p.eval("(() => { const b = document.querySelector('#screens .btn.primary, #screens #b-ok'); if (b) b.click(); return 1; })()"); await sleep(300);
    await p.eval('play()');
    await untilG("G.Guide.notes().seen.includes('gate')", 20);
    const n3 = await J('return G.Guide.notes();');
    check(n3.seen.includes('clear') && n3.seen.includes('gate'), 'the area cleared: the boon\'s note and the gates\' ' + JSON.stringify(n3));
    await untilG("G.Guide.notes().seen.includes('haul_in')", 20);
    check(await p.eval("G.Guide.notes().seen.includes('haul_in')"), 'the area cleared: the note on what came into the bag');
    const n3b = await J("const n = G.Guide.notes(), all = n.queue.concat(n.now ? [n.now] : []); return all.filter((q, i) => all.indexOf(q) !== i);");
    check(!n3b.length, 'a note met is not queued twice ' + JSON.stringify(n3b));

    // ---- back in the hall: the guide stays over; the station starts it again
    await p.eval("G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter(); play()"); await p.gameFor(0.4);
    check(!(await p.eval('card()')), 'back in the hall after the lift: no card');
    await p.eval("G.Lobby.open('training'); 1"); await sleep(300);
    const m1 = await J("return [...document.querySelectorAll('#screens .hs-opt')].map((c) => c.textContent.trim().slice(0, 14));");
    check(m1.some((t) => /最初から/.test(t)) && m1.some((t) => /操作の一覧/.test(t)), 'the 手引き station: again from the start, the list of controls ' + JSON.stringify(m1));
    const m1h = await J("const h = document.querySelector('#screens h2.hs-h'), b = document.querySelector('#screens #hs-back'); return { svg: !!(h && h.querySelector('svg')), word: b ? b.textContent.trim() : '', esc: !!(b && b.hasAttribute('data-esc')), emoji: /[\\u{1F300}-\\u{1FAFF}\\u2600-\\u27BF]/u.test(document.getElementById('screens').textContent) };");
    check(m1h.svg && /閉じる/.test(m1h.word) && m1h.esc && !m1h.emoji, 'its screen in the hall\'s manner: the line drawing in the heading, one 閉じる at the foot (Esc), no emoji ' + JSON.stringify(m1h));
    await shot(p, 'progress_guide_11_station_menu');
    await p.eval("[...document.querySelectorAll('#screens .hs-opt')].find((c) => /操作の一覧/.test(c.textContent)).click(); 1"); await sleep(250);
    await p.eval("[...document.querySelectorAll('#screens .hs-opt')].find((c) => /動く/.test(c.textContent)).click(); 1"); await sleep(250);
    const m2 = await p.eval("document.getElementById('screens').textContent");
    check(/グラップル/.test(m2) && /パイルドライバー/.test(m2), 'a page of the list: what each thing does');
    check(/戻る/.test(await p.eval("document.querySelector('#screens #hs-back').textContent")), 'a page: its button goes 戻る (back to the list)');
    await shot(p, 'progress_guide_12_list_page');
    await p.eval("G.Lobby.closeUI(); G.Lobby.open('training'); 1"); await sleep(250);
    // (the station's menu waited for: drawn a moment late on a busy machine, its option was looked for before it was there)
    await p.until("[...document.querySelectorAll('#screens .hs-opt')].some((c) => /最初から/.test(c.textContent))", 8000).catch(() => {});
    await p.eval("[...document.querySelectorAll('#screens .hs-opt')].find((c) => /最初から/.test(c.textContent)).click(); play()"); await p.gameFor(0.4);
    const g1 = await J('return { s: gs(), seen: Object.keys(G.save.data.guide.seen).length };');
    check(g1.s.step === 'look' && !g1.s.end && g1.seen === 0, 'again from the start: the first goal, the notes forgotten ' + JSON.stringify(g1));

    // ---- skipped: Backspace held, the card's button
    await p.eval("kd('Backspace')"); await p.gameFor(1.2); await p.eval("ku('Backspace')");
    const k1 = await J('return gs();');
    check(k1.step === 'move' && k1.done.includes('look'), 'Backspace held: that goal skipped ' + k1.step);
    await p.eval("kd('AltLeft'); 1"); await p.frames(3);
    const k2 = await J("const b = document.querySelector('#guide button[data-a=\"skip\"]'); return { vis: !!b && getComputedStyle(b).display !== 'none' };");
    check(k2.vis, 'Alt held: the card\'s buttons can be pressed');
    await shot(p, 'progress_guide_13_alt_buttons');
    // (Alt let go: the lock is asked for again, and headless, where it is never given, "click to resume" comes up after a moment)
    await p.eval("document.querySelector('#guide button[data-a=\"skip\"]').click(); ku('AltLeft'); 1"); await sleep(700); await p.eval('play()'); await p.gameFor(0.2);
    check((await p.eval('gs().step')) === 'range', 'the card\'s 飛ばす: the next goal');
    // ---- the setting off: nothing shows
    await p.eval("G.save.data.settings.askTutorial = false; 1"); await p.gameFor(0.3);
    check(!(await p.eval('card()')), 'the setting 案内を出す off: no card');
    await p.eval("G.save.data.settings.askTutorial = true; 1"); await p.gameFor(0.3);
    check(!!(await p.eval('card()')), 'on again: the card is back where it was');
    // ---- stopped altogether
    await p.eval("kd('AltLeft'); 1"); await p.frames(2);
    await p.eval("document.querySelector('#guide button[data-a=\"quit\"]').click(); ku('AltLeft'); 1"); await sleep(700); await p.eval('play()'); await p.gameFor(0.3);
    const q1 = await J('return { s: gs(), card: card() };');
    check(q1.s.end && !q1.card, '案内をやめる: over, no card ' + JSON.stringify(q1.s.step));

    // ---- a save with runs in it: nothing starts by itself; an old "never ask" save: the setting is off
    await p.eval("(() => { const d = G.save.data; delete d.guide; d.records.runs = 3; G.save.write(); G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter(); play(); return 1; })()"); await p.gameFor(0.4);
    const o1 = await J('return { s: gs(), card: card(), quiet: G.save.data.guide.quiet };');
    check(o1.s.end && !o1.card && o1.quiet, 'a save that has been played: the guide does not start, the notes stay quiet ' + JSON.stringify(o1.s));
    check(await p.eval("(() => { G.save.data.settings.askTutorial = false; return !G.Guide.on(); })()"), 'an old 今後は聞かない (askTutorial false): the guide is off');
    await p.eval("G.save.data.settings.askTutorial = true; 1");
    // the settings screen calls it 案内を出す
    await p.eval("G.ui.settings(() => {}); 1"); await sleep(200);
    check(/案内を出す/.test(await p.eval("document.getElementById('screens').textContent")), 'the settings: 案内を出す');
    await p.eval("G.ui.clearScreen(); 1");
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 600));

    // ---- a phone: the same card in the phone's words, its buttons pressed by a finger
    process.env.COOP_W = '844'; process.env.COOP_H = '390';
    const m = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
    const MJ = async (expr) => JSON.parse(await m.eval(`JSON.stringify((() => { ${expr} })())`));
    await m.until("window.G && G.game && G.game.state === 'title'", 90000); await m.booted();
    await m.eval("localStorage.removeItem('abyssal_descent_save_v1'); location.reload(); 1"); await sleep(1500);
    await m.until("window.G && G.game && G.game.state === 'title'", 90000); await m.booted(); await m.eval(HELP);
    await m.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true; G.Lobby.enter(); play()"); await m.gameFor(0.5);
    const p1 = await MJ("const b = document.querySelector('#guide button[data-a=\"skip\"]'); const r = b && b.getBoundingClientRect(); return { s: gs().step, card: card(), btn: !!r && r.width > 0 && getComputedStyle(b).display !== 'none', w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0 };");
    check(p1.s === 'look' && /画面の右側/.test(p1.card) && /左のスティック/.test(p1.card) && !/WASD|マウス/.test(p1.card), 'a phone: the goal in the phone\'s words ' + p1.card.slice(0, 90));
    check(p1.btn && p1.h >= 32 && p1.w >= 48, 'a phone: the card has buttons a finger can press ' + JSON.stringify(p1));
    if (SHOTS) { await m.frames(4); await m.shot(path.join(SHOTS, 'progress_guide_14_phone.png')); }
    await m.eval("document.querySelector('#guide button[data-a=\"skip\"]').click(); 1"); await m.gameFor(0.3);
    const p2 = await MJ("return { s: gs().step, card: card() };");
    check(p2.s === 'move' && /ジャンプボタン/.test(p2.card), 'a phone: 飛ばす pressed, the next goal names the jump button ' + p2.card.slice(0, 90));
    if (SHOTS) { await m.frames(4); await m.shot(path.join(SHOTS, 'progress_guide_15_phone_move.png')); }
    check(!m.errs.length, 'no errors on the phone ' + m.errs.slice(0, 3).join(' | ').slice(0, 600));

    // ---- a shared hall: the host and a guest each have their own guide, neither waits on the other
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
    await h.eval('play(); 1'); await g.eval('play(); 1'); await h.gameFor(0.4);
    const c0 = { h: await h.eval("G.Guide.state().step + '|' + card().slice(0, 30)"), g: await g.eval("G.Guide.state().step + '|' + card().slice(0, 30)"), n: await h.eval('G.Coop.players.size') };
    check(c0.n === 2 && /^look\|/.test(c0.h) && /^look\|/.test(c0.g), 'a shared hall: the host and the guest each have the first goal ' + JSON.stringify(c0));
    await g.eval('G.Guide.skip(); G.Guide.skip(); 1'); await g.gameFor(0.3);
    const c1 = { h: await h.eval('G.Guide.state().step'), g: await g.eval('G.Guide.state().step'), hs: await h.eval('G.game.state'), gs: await g.eval('G.game.state') };
    check(c1.g === 'range' && c1.h === 'look' && c1.hs === 'playing' && c1.gs === 'playing', 'the guest goes on by itself, the host is not moved nor stopped ' + JSON.stringify(c1));
    if (SHOTS) { await g.frames(4); await g.shot(path.join(SHOTS, 'progress_guide_16_coop_guest.png')); }
    await h.eval('G.Guide.quit(); 1'); await h.gameFor(0.3);
    check(await g.eval("G.Guide.state().step === 'range' && !!document.querySelector('#guide.on')"), 'the host stops its guide: the guest\'s goes on');
    check(!h.errs.length && !g.errs.length, 'no errors in the shared hall ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 600));
    h.close(); g.close();
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL OK');
  process.exit(fails.length ? 1 : 0);
})();
