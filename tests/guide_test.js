'use strict';
// The guide (js/guide.js, its drawings js/tutprompt.js and js/guidecard.js), alone. A fresh save in the hall of descent: two goals only, the
// class and the lift - a light on the floor leads to each, a big key says the one thing to press. The class screen's three parts are lit one
// after another while the classes pass by, then it is yours to compare and take; closed with or without a change, the goal is done. The other
// stations say one line the first time each is come near. What is done is kept, a page loaded again goes on from there; the lift ends it. In
// the first run the controls come as they are of use, the world never standing still but before the gates; what is met comes once, two an
// area at most; an element in sight leads to the first reaction; a control long unused is called to mind once. A save that has runs in it
// starts nothing; the prologue played to its end leaves the controls out; while it is on, the door is shut. The 手引き station and the
// pause's 操作: every control with its keys, the figure doing it, the first run's words again. A phone: its own button lit, the finger
// drawn, nothing over the buttons. A shared hall: nothing of it, the door open. SHOTS=<dir>: pictures of the way through.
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
    // (the prologue's stand-in: every call of the real one, doing nothing)
    window.PRO0 = window.PRO0 || Object.keys(G.Prologue || {}); window.proAs = (on, done) => { const o = {}; for (const k of window.PRO0) o[k] = () => null; G.Prologue = Object.assign(o, { active: () => on, done: () => done, start: () => { window.proN = (window.proN || 0) + 1; } }); };
    window.goBy = (id, d) => { const s = G.Lobby.stations.find((q) => q.id === id), P = G.player, O = G.Lobby.LAYOUT.origin, x = O.x, z = O.z, n = Math.hypot(x - s.pos.x, z - s.pos.z) || 1; P.pos.set(s.pos.x + (x - s.pos.x) / n * d, 0.001, s.pos.z + (z - s.pos.z) / n * d); P.vel.set(0, 0, 0); P.yaw = Math.atan2(-(s.pos.x - P.pos.x), -(s.pos.z - P.pos.z)); P.pitch = -0.02; return 1; };
    window.play = () => { G.ui.clearScreen(); G.game.state = 'playing'; return 1; };
    window.kd = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c, key: c, bubbles: true, cancelable: true }));
    window.ku = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c, key: c, bubbles: true, cancelable: true }));
    // ms of the game's own time, not the clock's (the game reads its input once a frame: on a busy machine a key held by the clock could be
    // pressed and let go between two frames); where the game's time does not go on, the clock's
    window.wait = (ms) => new Promise((r) => { const t0 = G.game.time, w0 = performance.now(); const f = () => { const s = G.game.state, live = s === 'playing' || s === 'inv' || s === 'buff' || s === 'dead', w = performance.now() - w0; if ((live ? G.game.time - t0 : w / 1000) * 1000 >= ms || w > 20000) r(1); else requestAnimationFrame(f); }; f(); });
    window.key = async (c, ms) => { kd(c); await wait(ms || 90); ku(c); await wait(60); return 1; };
    window.gs = () => G.Guide.state();
    // what is up: the word beside the key, its keys, the note, the words of a stop
    const on = (e) => !!(e && e.classList.contains('on'));
    window.up = () => { const b = document.getElementById('tu'), n = document.getElementById('tu-note'), s = document.getElementById('tu-stop'), m = document.getElementById('guide-mk'); return { id: G.Prompt.now(), word: on(b) ? b.querySelector('.tu-w').textContent : '', keys: on(b) ? [...b.querySelectorAll('[data-a]')].map((e) => e.dataset.a) : [], note: on(n) ? n.textContent : '', noteId: G.Prompt.noteNow(), stop: G.Prompt.stopId(), said: on(s) ? s.textContent : '', iris: on(document.getElementById('guide-iris')), mark: on(m) ? { txt: m.textContent, off: m.classList.contains('off') } : null, state: G.game.state }; }; 1`;
  const shot = async (p, name) => { if (SHOTS) { await p.frames(4); await sleep(400); await p.shot(path.join(SHOTS, name + '.png')); } };
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  // (true once expr holds; false when s seconds of the game's own time go by first, or two minutes of the clock)
  const untilG = async (p, expr, s) => {
    const t0 = await p.eval('G.game.time'), w0 = Date.now();
    while (Date.now() - w0 < 120000) {
      const [ok, t] = await J(p, `let v = false; try { v = !!(${expr}); } catch (e) { /* not yet */ } return [v, G.game.time];`);
      if (ok) return true;
      if (t - t0 > s) return false;
      await sleep(80);
    }
    return false;
  };
  // (by the clock: where the game's time stands)
  const holds = async (p, expr, ms) => { const w0 = Date.now(); while (Date.now() - w0 < (ms || 8000)) { if (await p.eval(`(() => { try { return !!(${expr}); } catch (e) { return false; } })()`)) return true; await sleep(60); } return false; };
  const click = async (p, x, y, button) => { for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x, y, button: button || 'left', clickCount: 1 }); await sleep(120); };
  // a stop gone past by a press of the mouse, once it hears it
  const past = async (p, id, button) => { await holds(p, `document.getElementById('tu-stop').classList.contains('go')`); await click(p, 40, 700, button); return holds(p, `G.Prompt.stopId() !== '${id}'`, 4000); };
  const mute = "G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true; 1";
  const home = async (p) => { await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted(); await p.eval(mute); await p.eval(HELP); };
  try {
    process.env.COOP_W = '1280'; process.env.COOP_H = '720';
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await home(p);
    await p.eval('G.save.write(); 1');

    // ---- a fresh save: in, and the first of the two goals
    const f0 = await J(p, 'return { g: G.save.data.guide || null, ask: G.save.data.settings.askTutorial };');
    check(!(f0.g && f0.g.hall) && f0.ask !== false, 'a fresh save: nothing of the hall\'s yet, the setting on ' + JSON.stringify(f0));
    await p.eval("G.Prologue = null; G.Lobby.enter(); play()"); await p.gameFor(0.4);
    const e0 = await J(p, 'return { s: gs(), u: up(), scr: document.querySelectorAll("#screens > *").length, obj: (document.getElementById("objective") || {}).textContent, closed: G.Guide.closed() };');
    check(e0.s.step === 'class' && e0.s.n === 2 && !e0.scr && e0.u.state === 'playing', 'the first time in: the class, one of two goals, nothing over the view ' + JSON.stringify({ step: e0.s.step, n: e0.s.n, scr: e0.scr, st: e0.u.state }));
    check(/クラス選びの台へ/.test(e0.obj), 'the hall\'s own line says the goal ' + e0.obj);
    check(e0.closed, 'the first steps alone: the door shut');
    check(await untilG(p, "up().word.includes('クラス選びの台へ')", 4), 'the goal said large, once');
    check(await untilG(p, 'gs().up === null', 8), 'and gone by itself after some seconds');
    // the way: a light on the floor and the light on the place, thinning as you come near, nothing at the place itself
    const way = "const m = []; G.world.group.traverse((o) => { if (o.material && o.material.uniforms && o.material.uniforms.len && o.material.uniforms.k) m.push(o.material.uniforms.k.value); });";
    await p.eval("goBy('armory', 11)"); await p.gameFor(0.8); const w1 = await J(p, way + ' return m;');
    await shot(p, 'guide_01_way');
    await p.eval("goBy('armory', 5.6)"); await p.gameFor(0.8); const w2 = await J(p, way + ' return m;');
    check(w1.length === 1 && w1[0] > 0.6 && w2[0] < w1[0] * 0.8, 'the way on the floor: strong from afar, thinner near ' + JSON.stringify([w1, w2]));
    await p.eval("goBy('armory', 11); G.player.yaw += Math.PI; 1"); await p.gameFor(0.3);
    const mk = (await J(p, 'return up();')).mark;
    check(mk && mk.off && /クラス選びの台/.test(mk.txt), 'turned away: its name at the edge with an arrow ' + JSON.stringify(mk));

    // ---- the bench: the key, its screen, the three parts
    await p.eval("goBy('armory', 2.4)");
    check(await untilG(p, "G.Prompt.now() === 'h_open' && up().keys.includes('interact')", 4), 'at the bench: the key to press ' + JSON.stringify(await J(p, 'return up();')));
    const w3 = await J(p, way + ' return m;'); await p.gameFor(0.6);
    check((await J(p, way + ' return m;'))[0] < 0.15, 'at the place itself the way is gone ' + JSON.stringify(w3));
    check(await p.eval("getComputedStyle(document.getElementById('interact-panel')).opacity === '0' || !document.getElementById('interact-panel').offsetWidth"), 'one word, not two: the station\'s own tag waits');
    await shot(p, 'guide_02_bench');
    const cls0 = await p.eval('G.player.cls');
    await p.eval("key('KeyE')");
    check(await holds(p, "gs().tour && gs().tour.i === 0 && up().iris"), 'the key opens it: its first part lit ' + JSON.stringify(await J(p, 'return [gs().tour, up()];')));
    const c0 = await p.eval("document.querySelector('.nc-list .nu-row.on').dataset.i || document.querySelector('.nc-list .nu-row.on').dataset.c");
    check(await holds(p, `(document.querySelector('.nc-list .nu-row.on').dataset.i || document.querySelector('.nc-list .nu-row.on').dataset.c) !== '${c0}'`), 'the classes pass by while it is said');
    await shot(p, 'guide_03_class_all');
    const over = "const s = document.getElementById('tu-stop').getBoundingClientRect(), h = G.GuideCard.holeBox(); return { in: s.left >= 0 && s.top >= 0 && s.right <= innerWidth && s.bottom <= innerHeight, apart: !h || s.left >= h.r - 1 || s.right <= h.l + 1 || s.top >= h.b - 1 || s.bottom <= h.t + 1, i: gs().tour && gs().tour.i };";
    const o0 = await J(p, over); check(o0.in && o0.apart, 'its words beside what is lit, on the screen ' + JSON.stringify(o0));
    await past(p, 'c_all', 'left');
    check(await holds(p, "gs().tour && gs().tour.i === 1"), 'a left click: the arms');
    const o1 = await J(p, over); check(o1.in && o1.apart, 'the arms: beside what is lit ' + JSON.stringify(o1));
    await past(p, 'c_arms', 'middle');
    check(await holds(p, "gs().tour && gs().tour.i === 2"), 'the middle button too: the skills'); await shot(p, 'guide_04_class_skills');
    const o2 = await J(p, over); check(o2.in && o2.apart, 'the skills: beside what is lit ' + JSON.stringify(o2));
    await holds(p, "document.getElementById('tu-stop').classList.contains('go')"); await p.eval("kd('Enter'); ku('Enter'); 1");
    check(await holds(p, "gs().tour && gs().tour.free && !up().iris"), 'Enter too: the screen is yours');
    check((await p.eval("document.querySelector('.nc-list .nu-row.on').dataset.i || document.querySelector('.nc-list .nu-row.on').dataset.c")) === c0, 'on the class it was on before ' + c0);
    check(await holds(p, "G.Prompt.now() === 'c_try' && up().word.includes('見比べる')"), 'then: look through them ' + JSON.stringify(await J(p, 'return up();')));
    for (let i = 0; i < 8 && (i < 3 || (await p.eval("G.Prompt.now() !== 'c_go'"))); i++) { await p.eval("kd('KeyS'); ku('KeyS'); 1"); await sleep(260); }
    check(await holds(p, "G.Prompt.now() === 'c_go'"), 'some looked at: the button that takes one'); await shot(p, 'guide_05_class_go');
    await p.eval("document.querySelector('#cls-back').click(); 1"); await sleep(250); await p.eval('play()');
    check(await untilG(p, "gs().step === 'lift'", 4) && (await p.eval('G.player.cls')) === cls0, 'closed without a change: done, the class as it was');
    check(await p.eval("!gs().tour && !up().iris && G.Prompt.now() !== 'c_go'"), 'nothing of it left over the hall');

    // ---- the stations: a line, once
    for (const [id, nm] of [['stele', '難易度の碑'], ['merit', '功績の台'], ['bell', 'フレンドの鐘']]) {
      await untilG(p, 'up().noteId === null && gs().up === null', 14); await p.eval(`goBy('${id}', 5.2)`);
      const ok = await untilG(p, `up().noteId === 'h_${id}' && up().note.includes('${nm}')`, 20); // (another line may have come first: it is let pass)
      check(ok && (await p.eval("G.game.state === 'playing' && gs().step === 'lift'")), `near the ${id}: its line, the game going on ` + JSON.stringify((await J(p, 'return up();')).note));
      if (id === 'stele') await shot(p, 'guide_06_station');
    }
    await untilG(p, 'up().noteId === null', 14); await p.eval("goTo(0, 6, 0); goBy('stele', 5.2)"); await p.gameFor(1.2);
    check((await p.eval('up().noteId')) !== 'h_stele', 'near it again: nothing more');

    // ---- kept: loaded again it goes on from the lift
    await p.eval('G.save.write(); location.reload(); 1'); await sleep(1500); await home(p);
    await p.eval("G.Prologue = null; G.Lobby.enter(); play()"); await p.gameFor(0.4);
    const r1 = await J(p, 'return gs();'); check(r1.step === 'lift' && r1.done.join() === 'class', 'loaded again: on from the lift ' + JSON.stringify([r1.step, r1.done]));
    // the 案内をやめる of the station, and the setting off
    await p.eval("G.save.data.settings.askTutorial = false; 1"); await p.gameFor(0.4);
    check(await p.eval('gs().step === null && !up().mark && gs().up === null && !G.Guide.closed()'), 'the setting off: nothing up, the door open');
    await p.eval("G.save.data.settings.askTutorial = true; 1"); await p.gameFor(0.4);
    check((await p.eval('gs().step')) === 'lift', 'on again: where it was');

    // ---- the lift: the run, its controls as they are of use
    const L = await J(p, 'const l = G.Lobby.LAYOUT.lift; return [l.x, l.z];');
    await p.eval(`goTo(${L[0]}, ${L[1]}, 0)`);
    await p.until('!!G.game.run && !G.game.run.lobby', 30000); await p.running(null, 90000); await p.eval('play()'); await p.gameFor(0.3);
    const r2 = await J(p, 'return { s: gs(), closed: G.Guide.closed(), end: G.save.data.guide.hall.end };');
    check(r2.end && r2.s.step === null && r2.s.fight && r2.closed, 'down the lift: the hall over, the first area\'s to come, the door still shut ' + JSON.stringify([r2.s.step, r2.closed]));
    // (unhurt, the foes standing: what is up is put there by the test)
    await p.eval("G.game.dev.god = true; window.foe1 = () => G.enemies.list.filter((e) => e.alive && !e.isTarget && !e.lobbyDummy).sort((a, b) => a.pos.distanceTo(G.player.pos) - b.pos.distanceTo(G.player.pos))[0]; window.look1 = (d) => { const e = foe1(), P = G.player; if (!e) return 0; const f = P.forward().setY(0).normalize(); e.pos.set(P.pos.x + f.x * d, G.world.floorBelow(P.pos.x + f.x * d, P.pos.y + 1.5, P.pos.z + f.z * d), P.pos.z + f.z * d); e.vel && e.vel.set(0, 0, 0); return 1; }; 1");
    await untilG(p, '!!foe1()', 20);
    // a foe before you
    let hit = false; for (let i = 0; i < 30 && !hit; i++) { await p.eval('G.player.pitch = 0; look1(9)'); await p.gameFor(0.3); hit = await p.eval("G.Prompt.now() === 'f_shoot' && up().word === '撃つ'"); }
    const s1 = await J(p, 'return up();');
    check(hit && s1.keys.includes('mouse:l') && /撃つ/.test(s1.word) && s1.state === 'playing', 'a foe in sight: the button that shoots, the game going on ' + JSON.stringify(s1)); await shot(p, 'guide_07_shoot');
    await p.eval("(() => { const e = foe1(); G.combat.damageEnemy(e, 1, { src: 'bullet', weapon: G.player.weapon, pos: e.pos.clone() }); return 1; })()").catch(() => {});
    if (!(await untilG(p, "G.Prompt.now() !== 'f_shoot'", 1.5))) await p.eval("foe1().lastHitT = G.game.time; 1");
    check(await untilG(p, "G.Prompt.now() !== 'f_shoot'", 3), 'hit: it goes');
    // a low magazine
    await p.eval("G.save.data.guide.seen.f_ads = G.save.data.guide.seen.f_goal = G.save.data.guide.seen.f_melee = G.save.data.guide.seen.f_skill = 1; G.Prompt.clear(); G.player.weapon.mag = 1; 1");
    check(await untilG(p, "G.Prompt.now() === 'f_reload' && up().keys.includes('reload')", 12), 'a low magazine: the key to reload ' + JSON.stringify(await J(p, 'return up();')));
    await p.eval("key('KeyR')"); check(await untilG(p, "G.Prompt.now() !== 'f_reload'", 5), 'reloaded: it goes');
    // hurt: the flask
    await p.eval("G.player.flask = Math.max(1, G.player.flask); G.player.hp = G.player.stats.maxHp * 0.3; 1");
    check(await untilG(p, "G.Prompt.now() === 'f_drink' && up().keys.includes('flask')", 5), 'hurt: the flask'); await p.eval("G.player.flask--; G.player.hp = G.player.stats.maxHp; 1");
    check(await untilG(p, "G.Prompt.now() !== 'f_drink'", 3), 'drunk: it goes');
    // an element on a foe, one of your own to answer it
    await p.eval("window.el0 = () => { const e = foe1(); e.auFix = 'water'; G.player.weapon.el = 'volt'; look1(9); }; el0(); 1");
    let rx = false; for (let i = 0; i < 24 && !rx; i++) { await p.eval('G.player.pitch = 0; el0(); 1'); await p.gameFor(0.3); rx = await p.eval("G.Prompt.now() === 'e_rx' && up().word === '雷属性を当てる'"); }
    check(rx, 'a foe with an element, yours another: led to it ' + JSON.stringify(await J(p, 'return up();'))); await shot(p, 'guide_08_element');
    await p.eval("(() => { const r = G.game.run.rx || (G.game.run.rx = {}); r.leak = (r.leak || 0) + 1; return 1; })()");
    check(await untilG(p, "up().noteId === 'elem' && up().note.includes('感電') || (up().noteId === 'elem' && up().note.includes('反応'))", 6), 'the first reaction: named, with what it does ' + JSON.stringify((await J(p, 'return up();')).note));
    await p.eval("(() => { const e = foe1(); if (e) e.auFix = null; G.player.weapon.el = null; return 1; })()");
    // two things met an area, at most
    await untilG(p, 'up().noteId === null', 12);
    await p.eval("G.player.revives = 1; for (const n of G.Guide.NOTES) if (!/^(att|armwear)$/.test(n.id)) G.save.data.guide.seen[n.id] = 1; delete G.save.data.guide.seen.att; delete G.save.data.guide.seen.armwear; 1");
    const met = await p.eval('gs().met');
    check(met <= 2 && (await p.eval('G.game.state')) === 'playing', 'no more than two things an area, the world never stopped so far ' + met);
    // the area cleared: the gates, the one stop
    await p.eval("G.enemies.list.forEach((e) => { if (e.alive && !e.isTarget) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear' }, 0); } }); G.game.objective && (G.game.objective.wave = G.game.objective.waves ? G.game.objective.waves.length : 0); 1");
    await untilG(p, 'G.game.areaCleared', 30);
    if (!(await p.eval('G.game.areaCleared'))) { await p.eval("G.enemies.list.forEach((e) => { if (e.alive && !e.isTarget) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear' }, 0); } }); G.game.clearArea && G.game.clearArea(); 1"); await untilG(p, 'G.game.areaCleared', 20); }
    await untilG(p, "!!document.querySelector('#screens :is(.card, .nu-card)')", 10);
    await p.eval("(() => { const c = document.querySelector('#screens :is(.card, .nu-card)'); if (c) { c.click(); c.click(); } return 1; })()"); await sleep(600);
    await p.eval("(() => { const b = document.querySelector('#screens .btn.primary, #screens #b-ok'); if (b) b.click(); return 1; })()"); await sleep(300);
    await p.eval('G.game.rewardPending = null; play()');
    await p.eval("window.atGate = () => { const P = G.player, x = G.world.exits.filter((e) => e.open && e.label).sort((a, b) => Math.hypot(P.pos.x - a.x, P.pos.z - a.z) - Math.hypot(P.pos.x - b.x, P.pos.z - b.z))[0]; if (!x) return 0; const q = (x.doorLabel || x.label).position; for (let d = 17; d > 3; d -= 1) for (let k = 0; k < 16; k++) { const X = q.x + Math.sin(k * Math.PI / 8) * d, Z = q.z + Math.cos(k * Math.PI / 8) * d, y = G.world.floorBelow(X, 3, Z), eye = q.clone().set(X, y + 1.65, Z); if (y > -20 && y < 4 && G.world.los(eye, eye.clone().sub(q).setLength(1.5).add(q))) { P.pos.set(X, y, Z); P.yaw = Math.atan2(-(q.x - X), -(q.z - Z)); P.pitch = Math.atan2(q.y - y - 1.6, Math.hypot(q.x - X, q.z - Z)); return 1; } } return 0; }; atGate()");
    let gt = false; for (let i = 0; i < 30 && !gt; i++) { await p.eval("G.game.state === 'playing' && atGate()"); await sleep(300); gt = await p.eval("G.Prompt.stopId() === 'f_gate'"); }
    const g1 = await J(p, 'return Object.assign(up(), { t: G.game.time, open: G.world.exits.filter((x) => x.open).length, rp: !!G.game.rewardPending, seen: Object.keys(G.save.data.guide.seen) });');
    check(gt && g1.state === 'modal' && g1.iris && /戻れない/.test(g1.said), 'the gates: the one stop of the first run ' + JSON.stringify(g1));
    await sleep(500); check((await p.eval('G.game.time')) === g1.t, 'time stands while it is up'); await shot(p, 'guide_09_gate');
    const y0 = await p.eval('G.player.weapon.mag'); await past(p, 'f_gate', 'left');
    check(await holds(p, "G.game.state === 'playing' && !up().iris"), 'a click goes on'); await p.gameFor(0.3);
    check((await p.eval('G.player.weapon.mag')) === y0, 'and is no shot in the game');
    await p.gameFor(1); check((await p.eval('gs().stop')) === null, 'the gates once only');

    // ---- a control long unused: called to mind once
    const nud = "(() => { const g = G.save.data.guide; g.fight = true; for (const n of G.Guide.NOTES) g.seen[n.id] = 1; g.seen.elem = 1; G.player.flask = 2; G.player.hp = G.player.stats.maxHp * 0.3; return 1; })()";
    await p.eval(nud); await p.gameFor(1.2); check((await p.eval('gs().up')) !== 'n_flask', 'used but a little while ago: nothing');
    await p.eval('window.a0 = G.game.area; G.game.area = a0 + 2; 1');
    check(await untilG(p, "G.Prompt.now() === 'n_flask'", 6), 'two areas on, hurt: the flask called to mind ' + JSON.stringify(await J(p, 'return up();')));
    await untilG(p, "G.Prompt.now() === null", 14); await p.gameFor(1.5); check((await p.eval('gs().up')) === null, 'once, not again in the area');
    await p.eval('G.game.area = a0; G.player.hp = G.player.stats.maxHp; 1');

    // ---- back in the hall: over; the station, the controls, the first run's words again
    await p.eval("G.Prompt.clear(); G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter(); play()"); await p.gameFor(0.5);
    check(await p.eval('gs().step === null && !up().mark && !G.Guide.closed()'), 'back in the hall: no goal, the door open');
    await p.eval("G.Lobby.open('training'); 1"); await holds(p, "document.querySelectorAll('#screens .nz-op').length > 5");
    const m1 = await J(p, "const q = (s) => [...document.querySelectorAll('#screens ' + s)]; return { ttl: (q('.nu-ttl')[0] || {}).textContent, kinds: q('.nz-tp').map((e) => e.textContent.trim()), rows: q('.nz-op').length, keys: q('.nz-op').every((e) => e.querySelector('.tu-k, .tu-ms')), again: !!q('#nz-again')[0], pro: !!q('#nz-pro')[0], esc: (q('[data-esc], #h-back')[0] || {}).textContent, emoji: /[\\u{1F300}-\\u{1FAFF}\\u2600-\\u27BF]/u.test(document.getElementById('screens').textContent) };");
    check(/手引き/.test(m1.ttl) && m1.kinds.length === 10 && m1.kinds[0] === '移動' && m1.rows >= 9 && m1.keys && m1.again && !m1.pro && /閉じる/.test(m1.esc) && !m1.emoji, 'the 手引き station: the kinds, each control with its keys, the first run\'s words again ' + JSON.stringify(m1));
    check(await holds(p, "!!document.querySelector('#nz-fig canvas') && !!G.NuClass._stage.move", 15000), 'the figure does the control chosen'); await shot(p, 'guide_10_controls');
    // (each kind, each row: a move there is for each, none of them breaks)
    const mv = await J(p, "const bad = []; let n = 0; for (const t of G.Guide.LIST) for (const r of (t.rows ? t.rows() : [])) { if (r.h) continue; n++; if (!G.Moves.has(r.id)) bad.push(r.id); if (!r.t) bad.push('no name'); } return { n, bad };");
    check(mv.n > 30 && !mv.bad.length, 'every control listed has its move ' + JSON.stringify(mv));
    await p.eval("[...document.querySelectorAll('.nz-tp')].find((e) => /スキル/.test(e.textContent)).click(); 1"); await sleep(300);
    const m2 = await J(p, "return { on: document.querySelectorAll('.nz-tp.on').length, t: document.getElementById('nz-lines').textContent, mv: G.NuClass._stage.move };");
    check(m2.on === 1 && /アルティメット/.test(m2.t) && m2.mv === 'skill', 'another kind: its controls, the figure with it ' + JSON.stringify([m2.on, m2.mv]));
    await p.eval("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowDown', key: 'ArrowDown', bubbles: true, cancelable: true })); 1"); await sleep(150);
    check(await p.eval("[...document.querySelectorAll('.nz-op')].findIndex((e) => e.classList.contains('on')) === 1 && G.NuClass._stage.move === 'ult'"), 'the keys go through them');
    await p.eval("[...document.querySelectorAll('.nz-tp')].find((e) => /属性/.test(e.textContent)).click(); 1"); await sleep(200);
    check(await p.eval("!document.querySelector('#nz-fig canvas') && document.querySelectorAll('#nz-lines li').length > 2"), 'a kind of words alone: no figure');
    await p.eval("G.save.data.guide.seen.x = 1; G.save.data.guide.fight = true; document.querySelector('#nz-again').click(); 1"); await sleep(300);
    const m3 = await J(p, "const g = G.save.data.guide; return { seen: Object.keys(g.seen).filter((k) => !k.startsWith('h_')).length, fight: g.fight, end: g.hall.end, scr: document.querySelectorAll('#screens .nz').length };");
    check(!m3.seen && m3.fight === false && m3.end && !m3.scr, 'the first run\'s words again: all of it new, the hall left as it was ' + JSON.stringify(m3));

    // ---- saves of other kinds
    const enter = async (js) => { await p.eval(`(() => { const d = G.save.data; G.Guide.clear(); G.Prologue = null; ${js}; G.save.write(); G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter(); play(); return 1; })()`); await p.gameFor(1.4); return J(p, 'const g = G.save.data.guide; return { step: gs().step, up: up(), quiet: g.quiet, fight: g.fight, end: g.hall.end, pro: g.prologue || null, closed: G.Guide.closed() };'); };
    const o3 = await enter("delete d.guide; d.records.runs = 3");
    check(o3.step === null && o3.end && o3.quiet && o3.fight && !o3.up.id && !o3.up.noteId && !o3.closed, 'a save that has been played: nothing by itself ' + JSON.stringify(o3));
    const o4 = await enter("d.guide = { prologue: { state: 2, cp: 0 } }; d.records.runs = 0; d.records.bestArea = 0; d.settings.lobbyAsked = false");
    check(o4.step === 'class' && o4.pro && o4.pro.state === 2 && !o4.quiet, 'the prologue\'s own part alone: the hall\'s goals begin, that part kept ' + JSON.stringify([o4.step, o4.pro]));
    const o5 = await enter("d.guide = { hall: { done: ['look', 'move', 'hud', 'class', 'melee'], end: false }, seen: {} }");
    check(o5.step === 'lift', 'a save part-way through the old goals: what is left is the lift ' + o5.step);
    // the prologue on: nothing of this, the door shut however soft; played to its end: the controls are left out
    await p.eval("window.ABYSS_GUIDE_SOFT = 1; proAs(true, false); 1"); await p.gameFor(0.3);
    check(await p.eval('G.Guide.closed()'), 'the prologue on: the door shut');
    await p.eval("window.ABYSS_GUIDE_SOFT = 0; proAs(false, true); 1");
    await p.eval("G.Lobby.open('training'); 1"); check(await holds(p, "!!document.querySelector('#nz-pro')"), 'the station: the prologue again');
    await p.eval("document.querySelector('#nz-pro').click(); 1"); await sleep(200); check((await p.eval('window.proN')) === 1, 'pressed: it starts'); await p.eval('play()');
    await p.eval("(() => { const g = G.save.data.guide; g.hall.end = true; g.quiet = g.fight = false; g.seen = {}; delete g.again; G.game.startRun({ id: 'normal', lv: 0 }, 0); return 1; })()"); await p.running(null, 90000); await p.eval('play()'); await p.gameFor(0.5);
    check(!(await p.eval('G.Guide.closed()')), 'the prologue played to its end: the first run without the controls, the door open');
    await p.eval("G.ui.settings(() => {}); 1"); await sleep(250); check(/案内を出す/.test(await p.eval("document.getElementById('screens').textContent")), 'the settings: 案内を出す'); await p.eval('G.ui.clearScreen(); 1');
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 600));

    // ---- a phone
    process.env.COOP_W = '844'; process.env.COOP_H = '390';
    const m = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
    await home(m); await m.eval("localStorage.removeItem('abyssal_descent_save_v1'); location.reload(); 1"); await sleep(1500); await home(m);
    await m.eval("G.Prologue = null; G.Lobby.enter(); play()"); await m.gameFor(0.4);
    check((await m.eval('gs().step')) === 'class', 'a phone: the same two goals');
    await m.eval("goBy('armory', 2.4)"); await untilG(m, "G.Prompt.now() === 'h_open'", 9); await sleep(500);
    // (its words and its hand over none of the buttons but the one meant, on the screen, no key named)
    const free = "const W = innerWidth, H = innerHeight, b = document.getElementById('tu').getBoundingClientRect(), w = [...document.querySelectorAll('#tu .tu-w, #tu .tu-ks > *')].map((e) => e.getBoundingClientRect()).filter((r) => r.width), hit = []; for (const e of document.querySelectorAll('#m-btns .mb')) { const r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).display === 'none' || +getComputedStyle(e).opacity < 0.05) continue; for (const q of w) if (r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top) { hit.push(e.dataset.id || e.className); break; } } return { hit, in: w.every((r) => r.left >= 0 && r.right <= W && r.top >= 0 && r.bottom <= H), n: w.length, top: Math.round(b.top), caps: document.querySelectorAll('#tu .tu-k, #tu .tu-ms').length };";
    const q1 = await J(m, free); check(!q1.hit.length && q1.in && !q1.caps, 'a phone: the words clear of the buttons, no key drawn ' + JSON.stringify(q1));
    if (SHOTS) await shot(m, 'guide_11_phone_bench');
    await m.eval("G.Lobby.open('armory'); 1"); check(await holds(m, "gs().tour && gs().tour.i === 0 && up().iris"), 'a phone: the class screen\'s parts too'); if (SHOTS) await shot(m, 'guide_12_phone_class');
    for (let i = 0; i < 3; i++) { const id = await m.eval('G.Prompt.stopId()'); await holds(m, "document.getElementById('tu-stop').classList.contains('go')"); await m.eval("document.getElementById('guide-iris').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 400, clientY: 200 })); 1"); await holds(m, `G.Prompt.stopId() !== ${JSON.stringify(id)}`, 3000); }
    check(await holds(m, "gs().tour && gs().tour.free && G.Prompt.now() === 'c_try'"), 'a phone: a tap goes on, then it is yours ' + JSON.stringify(await J(m, 'return [gs().tour, up().id];')));
    await m.eval('G.Lobby.closeUI(); play(); 1'); check(await untilG(m, "gs().step === 'lift'", 4), 'a phone: closed, done');
    // the finger: flicked, held
    for (const [k, h, c] of [["['skill1']", 'false', 'g-flick'], ["['grapple']", 'true', 'g-hold'], ["['jump']", 'false', 'g-tap'], ["['wasd']", 'false', 'g-stick']]) {
      await m.eval(`G.Guide.quit(); G.Prompt.clear(); G.Prompt.show({ id: 'zz', keys: ${k}, text: 'テスト', hold: ${h}, idle: 0.1 }); 1`); await m.gameFor(0.6);
      const z = await J(m, `const h = document.getElementById('tu-hand'); return { on: !!h && !!h.querySelector('.at.on'), c: !!h && h.classList.contains('${c}') };`); const f1 = await J(m, free);
      check(z.on && z.c && !f1.hit.length, `a phone: ${k} - the finger drawn doing it ` + JSON.stringify([z, f1.hit]));
    }
    await m.eval("G.Prompt.clear(); G.game.state = 'paused'; G.ui.help(() => G.ui.pause()); 1"); await holds(m, "document.querySelectorAll('.gd-op, .nz-op').length > 5");
    const mo = await J(m, "return { tabs: document.querySelectorAll('.gd-tabs button, .nz-tp').length, rows: document.querySelectorAll('.gd-op, .nz-op').length, demo: !!document.querySelector('.gd-demo .tu-hd, #nz-fig .tu-hd'), t: document.getElementById('screens').textContent };");
    check(mo.tabs === 10 && mo.rows > 7 && mo.demo && !/WASD|マウス|Shift/.test(mo.t), 'a phone: its own page of the controls, the finger at the one chosen ' + JSON.stringify([mo.tabs, mo.rows, mo.demo])); if (SHOTS) await shot(m, 'guide_13_phone_controls');
    check(!m.errs.length, 'no errors on the phone ' + m.errs.slice(0, 3).join(' | ').slice(0, 600));

    // ---- a shared hall: for one alone - nothing up on either page, the door open
    await m.eval("localStorage.removeItem('abyssal_descent_save_v1'); 1"); m.close();
    process.env.COOP_W = '1280'; process.env.COOP_H = '720';
    const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', code = 'G' + Array.from({ length: 6 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
    const room = async (q) => {
      const x = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1&${q}`);
      await x.until('window.G && G.Coop && G.Lobby && G.Lobby.active && G.game.stage === "lobby"', 150000);
      await x.booted(); await x.eval(HELP); await x.eval(mute); await x.eval('play(); G.Guide.restart(); 1');
      return x;
    };
    const h = await room(`room=${code}&host=1&name=ホスト`);
    await h.until("G.Coop.role === 'host' && G.Coop._inRoom", 30000).catch(() => {});
    const g = await room(`join=${code}`);
    await g.until("G.Coop.role === 'guest' && G.Coop._inRoom", 60000).catch(() => {});
    await h.until('G.Coop.players.size === 2', 15000).catch(() => {});
    await h.eval('play(); 1'); await g.eval('play(); 1'); await h.gameFor(0.8);
    const cc = await Promise.all([h, g].map((x) => J(x, 'return { tog: G.Guide.together(), u: up(), step: gs().step, closed: G.Guide.closed(), end: gs().end };')));
    check(cc.every((c) => c.tog && !c.u.id && !c.u.mark && !c.u.iris && c.step === null && !c.closed && c.u.state === 'playing' && !c.end), 'a shared hall: nothing up on both pages, kept for later, the door open ' + JSON.stringify(cc));
    check(!h.errs.length && !g.errs.length, 'no errors in the shared hall ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 600));
    h.close(); g.close();
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL OK');
  process.exit(fails.length ? 1 : 0);
})();
