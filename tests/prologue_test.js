'use strict';
// The prologue (js/prologue.js, prologue_map.js): the first minutes of a save never played.
//  - who is led into it: a new save's 入る; not a save that has been played, not one that has passed over it, not a test's page;
//  - played from the lift to the hall by a bot with a person's keys (prologue_bot.js): every scene in its order, every thing asked for asked,
//    the HUD's parts come one after another; at the end standing in the hall, the save saying so, nothing of it in the records;
//  - left part-way (the pause menu's タイトルへ) and gone on with from the same scene, with what is carried there; or passed over from there;
//  - passed over with the key held, and from the pause menu; asked for again from the hall it changes nothing that is kept;
//  - it cannot be lost: a fall puts you back unhurt, a blow that would kill does not, a gun gone comes back, a foe fallen out of the world
//    or out of reach does not hold the scene up;
//  - what a newcomer does wrong, one by one, and after each the bot plays on to the scene after: into the chasm, into the shaft, the magazine shot
//    dry, a minute of standing still, all the way back, the page loaded anew in the middle of it, health gone.
// Pictures: E:/dev-work/abyssal-descent/out/prologue/ (PROLOGUE_OUT to change). PROLOGUE_ONLY=play,back,... runs those parts only.
//   PROLOGUE_PORT=9985 node tests/prologue_test.js     (the page on 9985, the browser's port 9986)
const path = require('path');
const fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const BOT = require('./prologue_bot.js');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.PROLOGUE_PORT || 9985;
const OUT = process.env.PROLOGUE_OUT || 'E:/dev-work/abyssal-descent/out/prologue';
const ONLY = (process.env.PROLOGUE_ONLY || '').split(',').filter(Boolean);
(async () => {
  try { fs.mkdirSync(OUT, { recursive: true }); } catch (e) { /* no pictures then */ }
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  let p = null;
  const J = async (expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const shot = async (name) => { try { await p.shot(path.join(OUT, name + '.png')); } catch (e) { /* no picture */ } };
  const want = (n) => !ONLY.length || ONLY.includes(n);
  const HELP = `G.game.debug = true; G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.input.requestLock = () => {}; window.ABYSS_PROLOGUE = 1; window.ABYSS_GUIDE_SOFT = 0;
    window.where = () => ({ st: G.game.state, on: G.Prologue.active(), hall: !!(G.Lobby && G.Lobby.active), sc: G.Prologue.scene(), rec: (G.save.data.guide || {}).prologue || null, runs: G.save.data.records.runs | 0, trans: !!G.game.transitioning, warm: !!G.game._warming });
    window.fresh = () => { G.save.data.records.runs = 0; G.save.data.records.bestArea = 0; delete G.save.data.settings.lobbyAsked; G.save.data.settings.askTutorial = true; delete G.save.data.guide; };
    window.begin = (n, o) => { if (window.__b) { __b.end(); } G.ui.clearScreen(); return G.Prologue.start(Object.assign({ at: n }, o || {})); }; 1`;
  const boot = async (phone) => {
    p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${phone ? 'mobile=1' : 'pc=1'}`);
    if (phone) await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await p.send('Emulation.setDeviceMetricsOverride', phone ? { width: 844, height: 390, deviceScaleFactor: 1, mobile: false } : { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.until("window.G && G.game && G.game.state === 'title'", 180000); await p.booted(); await p.eval(HELP); await sleep(300);
  };
  const into = async () => { await p.until('G.Prologue.active() && !G.game._warming && !G.game.transitioning', 60000); await sleep(200); };
  // 続きから: the row marked, then 選ぶ
  const goOn = async () => { const click = (re) => p.eval(`(() => { const b = [...document.querySelectorAll('#screens button, #screens .choice, #screens [data-i]')].filter((q) => ${re}.test(q.textContent)).pop(); if (b) b.click(); return !!b; })()`); await click('/続きから/'); await sleep(350); if (await p.eval("G.game.state === 'title' && !G.game.transitioning")) await click('/^\\s*選ぶ/'); };
  // the bot plays on from here until the scene after n has begun
  const onward = async (n, what, pre) => { await p.eval('window.__b && __b.end(); ' + BOT); if (pre) await p.eval(pre + '; 1'); const ok = await p.until(`G.Prologue.scene() > ${n}`, 90000).then(() => true, () => false), q = await J('const P = G.player; __b.end(); for (const c in G.input.keys) G.input.keys[c] = false; G.input.mouse[0] = false; return [G.Prologue.scene(), +P.pos.x.toFixed(1), +P.pos.y.toFixed(1), +P.pos.z.toFixed(1), G.Prompt.now(), __b.log.slice(-3)];'); check(ok, `${what}: goes on (${JSON.stringify(q)})`); if (!ok) await shot('stuck_' + n); };
  const hall = async () => { await p.until('G.Lobby.active && !G.game._warming && !G.game.transitioning', 60000); await sleep(200); };
  try {
    await boot(false);
    // ---- who is led into it
    if (want('who')) {
      const r = await J(`const R = G.save.data.records, out = {}; fresh(); out.fresh = G.Prologue.due(); window.ABYSS_PROLOGUE = 0; const s = window.ABYSS_GUIDE_SOFT; window.ABYSS_GUIDE_SOFT = true; out.test = G.Prologue.due(); window.ABYSS_GUIDE_SOFT = s; window.ABYSS_PROLOGUE = 1;
        R.runs = 3; out.played = G.Prologue.due(); R.runs = 0; G.save.data.guide = { hall: { done: [], end: true } }; out.quiet = G.Prologue.due(); G.save.data.guide = { prologue: { state: 3, cp: 0 } }; out.past = G.Prologue.due(); out.pd = G.Prologue.done() && G.Prologue.skipped(); G.save.data.guide = { prologue: { state: 1, cp: 4 } }; out.part = G.Prologue.due(); G.save.data.settings.askTutorial = false; fresh(); return out;`);
      const tg = await J("const was = G.Guide.together; fresh(); G.Guide.together = () => true; const o = [G.Prologue.due(), G.Prologue.start({ at: 0 }), G.game.transitioning]; G.Guide.together = was; return o;"); check(!tg[0] && !tg[1] && !tg[2], `with others there it does not begin (${tg})`);
      check(r.fresh && r.part, `a save never played, and one left part-way, are led into it (${r.fresh}, ${r.part})`);
      check(!r.played && !r.quiet && !r.past && !r.test && r.pd, `a save played, one of before, one passed over, a test's page are not (${JSON.stringify(r)})`);
    }
    // ---- from the lift to the hall
    if (want('play')) {
      await p.eval('fresh(); G.ui.title(); 1'); const coins0 = await J('return [G.save.data.records.runs, JSON.stringify(G.save.data.meta || {}), JSON.stringify(G.save.data.codex || G.save.data.found || {}), JSON.stringify(G.save.data.records)];');
      await p.eval("document.getElementById('t-enter').click(); 1"); await into();
      const s0 = await J("const h = [...document.documentElement.classList].filter((c) => /^tu-h-/.test(c)); return { w: where(), h: h.length, guns: G.player.weapons.length, ride: G.world.prologue.cageA.y };");
      check(s0.w.on && s0.w.sc === 0 && s0.guns === 0 && s0.h >= 8, `入る leads into it: hands empty, no part of the HUD up (${JSON.stringify(s0)})`);
      await p.eval(BOT); await p.eval("window.__see = new Set(); window.__hud = []; window.__scs = []; window.__hp = 1e9; window.__iv = setInterval(() => { const n = G.Prompt.now(); if (n) __see.add(n); if (G.Prompt.stopped()) __see.add('!' + document.querySelector('#tu-stop b').textContent); if (G.Prompt.stopped() && G.Prologue.scene() === 4 && !window.__red) { const e = G.enemies.list.find((q) => q.alive), h = G.GuideCard.holeBox(), v = e && e.centerPos().project(G.camera), s = document.getElementById('tu-stop').getBoundingClientRect(); window.__red = h && v ? [v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95, h.b - h.t > 120, s.bottom <= h.t + 4 || s.top >= h.b - 4 || s.left >= h.r - 4 || s.right <= h.l + 4] : [false]; } if (G.Prologue.active() && G.Prologue.scene() < 11 && G.world.prologue.exit.open) window.__early = G.Prologue.scene(); if (!G.Prologue.active()) return; const s = G.Prologue.scene(); if (__scs[__scs.length - 1] !== s) __scs.push(s); __hp = Math.min(__hp, G.player.hp); for (const k of ['hp', 'ammo', 'rope', 'flask', 'skills', 'items', 'goal']) if (G.Prompt.hudShown(k) && !__hud.includes(k)) __hud.push(k); }, 60); 1");
      const t0 = Date.now(); let same = 0, lw = '';
      while (Date.now() - t0 < 600000) {
        const q = await J('const P = G.player; return [G.Prologue.active(), G.Prologue.scene(), Math.round(P.pos.x), Math.round(P.pos.z), G.enemies.list.filter((e) => e.alive).length, G.game.state, __b.on].join()'); if (/^false/.test(q)) break;
        if (q === lw) { if (++same > 90) { console.log('     stands still at ' + q); break; } } else { same = 0; lw = q; } await sleep(500);
      }
      const secs = Math.round((Date.now() - t0) / 1000), r = await J('clearInterval(__iv); return { see: [...__see], hud: __hud, scs: __scs, hp: __hp, red: window.__red || null, early: window.__early === undefined ? null : __early, log: __b.log.slice(-14) };');
      check(r.scs.join() === '0,1,2,3,4,5,6,7,8,9,10,11,12', `every scene in its order (${r.scs.join()}; ${secs} s)`);
      const all = ['look', 'move', 'run', 'jump', 'crouch', 'gun', 'fire', 'aim', 'head', 'blade', 'hit', 'guard', 'hook', 'pile', 'box', 'skill', 'nade', 'ult', 'chest', 'all', 'bag', 'wear', 'lift', '!赤い円'], miss = all.filter((k) => !r.see.includes(k) && !(k === 'gun' && r.see.includes('gun')));
      check(!miss.length, `each thing is asked for where it is needed (missing: ${miss.join() || 'none'}; seen ${r.see.length})`);
      check(r.hud.indexOf('ammo') === 0 && r.hud.indexOf('hp') === 1 && r.hud.indexOf('rope') < r.hud.indexOf('skills') && r.hud.indexOf('skills') < r.hud.indexOf('goal'), `the HUD's parts come as they are taught (${r.hud.join()})`);
      check(r.red && r.red.every(Boolean), `the red circle: the world stands with the one who makes it in view, the light on them, the words clear of it (${JSON.stringify(r.red)})`);
      check(r.early === null, `the gate at the end stays shut until the hall is won (${r.early})`);
      check(r.hp > 0, `never without health (lowest ${Math.round(r.hp)})`); if (r.scs.length < 13) console.log(r.log.join('\n'));
      if (await p.eval('G.Prologue.active()')) { await shot('stuck'); await p.eval('G.Prologue.skip(); 1'); } await hall(); await sleep(2500); await shot('hall');
      const e = await J('const P = G.player; return { w: where(), hud: [...document.documentElement.classList].filter((c) => /^(tu-h-|pr-)/.test(c)), z: P.pos.z - G.Lobby.LAYOUT.origin.z, on: G.Lobby.liftState().on, cls: P.cls, guns: P.weapons.length };');
      check(e.w.hall && e.w.rec.state === 2 && e.w.runs === coins0[0], `it ends standing in the hall, written down as played, no run counted (${JSON.stringify(e.w)})`);
      check(!e.hud.length && !e.on && e.guns > 0, `the whole HUD is back, off the lift, the class's own kit in hand (${JSON.stringify(e)})`);
      const c1 = await J('return [G.save.data.records.runs, JSON.stringify(G.save.data.meta || {}), JSON.stringify(G.save.data.codex || G.save.data.found || {}), JSON.stringify(G.save.data.records)];'); check(JSON.stringify(c1) === JSON.stringify(coins0), 'nothing of it in the records, the 功績 or the codex');
    }
    // ---- left part-way, gone on with; passed over
    if (want('back')) {
      await p.eval('fresh(); begin(6); 1'); await into(); await p.eval('G.game.debug = false; G.ui.pause(); 1');
      const m = await J("return { q: document.querySelector('#p-quit').textContent, s: !!document.querySelector('#p-skip') };"); check(m.q === 'タイトルへ' && m.s, `the pause menu has タイトルへ and 序章を飛ばす (${JSON.stringify(m)})`);
      await shot('pause'); await p.eval("G.game.debug = true; document.querySelector('#p-quit').click(); 1"); await p.until("G.game.state === 'title'", 30000);
      const w1 = await J('return where();'); check(!w1.on && w1.rec.state === 1 && w1.rec.cp === 6, `left for the title, the place is kept (${JSON.stringify(w1.rec)})`);
      await p.eval("document.getElementById('t-enter').click(); 1"); await sleep(600); await shot('goon'); const t = await p.eval("document.querySelector('#screens').innerText"); check(/続きから/.test(t) && /飛ばす/.test(t), '入る then asks: 続きから or 飛ばす');
      await goOn(); await into();
      const w2 = await J('return Object.assign(where(), { guns: G.player.weapons.length, blade: G.player.melee.id, hook: G.Prompt.hudShown("ammo"), z: G.player.pos.z });'); check(w2.on && w2.sc === 6 && w2.guns === 1 && w2.blade === 'm_basic' && w2.hook, `gone on with from there, with what is carried there (${JSON.stringify(w2)})`);
      await p.eval("window.dispatchEvent(new KeyboardEvent('keydown', { code: G.Prologue.skipKey() })); 1"); await sleep(500); await shot('skip'); await p.until('!G.Prologue.active() || G.game.transitioning', 40000).catch(() => {}); await p.eval("window.dispatchEvent(new KeyboardEvent('keyup', { code: G.Prologue.skipKey() })); 1"); await hall();
      const w3 = await J('return Object.assign(where(), { due: G.Prologue.due(), sk: G.Prologue.skipped() });'); check(w3.hall && w3.rec.state === 3 && !w3.due && w3.sk, `the key held passes over it, into the hall (${JSON.stringify(w3)})`);
      await p.eval('begin(0, { again: true }); 1'); await into(); await p.eval('G.game.debug = false; G.ui.pause(); 1'); await p.eval("G.game.debug = true; document.querySelector('#p-skip').click(); 1"); await hall(); const w4 = await J('return where();'); check(w4.hall && w4.rec.state === 3, `asked for again, and passed over from the pause menu: what is kept stays (${JSON.stringify(w4.rec)})`);
    }
    // ---- it cannot be lost
    if (want('safe')) {
      await p.eval('fresh(); begin(1); 1'); await into(); await p.eval('G.player.pos.set(33, 0.03, 126.7); 1'); await sleep(400);
      await p.eval('G.player.pos.set(44, -11, 126); 1'); await p.until('G.player.pos.y > -0.5', 9000).catch(() => {}); await sleep(200); const f = await J('const P = G.player; return { x: P.pos.x, y: P.pos.y, hp: P.hp / P.stats.maxHp };'); check(f.x < 41 && f.y > -0.5 && f.hp > 0.99, `a fall into the chasm: back on the near side, unhurt (${JSON.stringify(f)})`);
      await p.eval('begin(4); 1'); await into(); await p.eval("G.combat.damagePlayer(99999, { src: 'melee' }); 1"); await sleep(400); const d = await J('const P = G.player; return { hp: P.hp, dead: !!P.dead, st: G.game.state };'); check(d.hp > 0 && !d.dead && d.st === 'playing', `a blow that would kill does not (${JSON.stringify(d)})`);
      await p.eval('G.player.weapons.length = 0; G.player.meleeMode = true; 1'); await p.until('G.player.weapons.length > 0', 15000).catch(() => {}); const g = await J('return G.player.weapons.length;'); check(g === 1, `the gun gone comes back (${g})`);
      await p.eval('G.player.pos.set(36, 0.03, 91.6); 1'); await sleep(500); await p.eval('for (const e of G.enemies.list) e.pos.y = -40; 1'); await p.until('G.world.prologue.bars.ogre.open', 15000).then(() => check(true, 'a foe fallen out of the world does not hold the scene up'), () => check(false, 'a foe fallen out of the world holds the scene up'));
      await p.eval('G.Prologue.skip(); 1'); await hall();
    }
    // ---- faults and odd ways out
    if (want('odd')) {
      // (to the title from behind the first black - as long a one as a first start's -, by the pause a lost window brings; then the hall is walked in as ever)
      await p.eval('fresh(); window.__wa = G.Warm.worldAsync; G.Warm.worldAsync = () => new Promise((ok) => setTimeout(ok, 2500)); begin(0); 1'); await p.until('G.Prologue.active() && G.game._warming', 30000); await p.eval("G.Warm.worldAsync = __wa; G.game.debug = false; G.ui.pause(); G.game.debug = true; document.querySelector('#p-quit').click(); 1"); await sleep(1500);
      const a = await J("return [G.game.state, !!G.game._warming, !!G.game.transitioning, document.getElementById('fade').className];"); check(a[0] === 'title' && !a[1] && !a[2] && !/on|ld/.test(a[3]), `to the title from behind the black: no black left (${JSON.stringify(a)})`);
      await p.eval('G.Lobby.enter(); 1'); await hall(); const z0 = await J('const q = G.player.pos; return [q.x, q.z];'); await p.eval("G.player.yaw = Math.PI; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); 1"); await p.until(`Math.hypot(G.player.pos.x - ${z0[0]}, G.player.pos.z - ${z0[1]}) > 1.5`, 6000).catch(() => {}); await p.eval("window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); 1"); const z1 = await J('const q = G.player.pos; return [q.x, q.z];'); check(Math.hypot(z1[0] - z0[0], z1[1] - z0[1]) > 0.5, `and the hall after it can be walked (${Math.hypot(z1[0] - z0[0], z1[1] - z0[1]).toFixed(1)} m)`);
      // (after a run whose area was cleared: its sweep does not take the foes here)
      await p.eval('G.game.clearSweep = true; G.game.areaCleared = true; begin(3, { again: true }); 1'); await into(); await sleep(1500); const n = await J('return [G.enemies.list.filter((e) => e.alive).length, !!G.game.clearSweep];'); check(n[0] === 3 && !n[1], `the sweep of an area cleared before does not go on in it (${JSON.stringify(n)})`);
      // (a fault in a scene: the same scene again; another one there: the next)
      await p.eval("window.__sc4 = G.Prologue.SC[4].fn; window.__nf = 0; G.Prologue.SC[4].fn = function* () { __nf++; yield 0.2; throw new Error('test'); }; begin(4); 1"); await into(); await p.until('G.Prologue.active() && G.Prologue.scene() === 5 && !G.game._warming', 30000).catch(() => {}); const f = await J('G.Prologue.SC[4].fn = __sc4; return [G.Prologue.scene(), __nf, G.Prologue.active()];'); check(f[0] === 5 && f[1] === 2 && f[2], `a scene that fails is begun again once, then passed (${JSON.stringify(f)})`);
      if (p.errs) p.errs = p.errs.filter((e) => !/test/.test(e));
      // (all of them struck down with the blade out: told to go back to the gun, or the way opens)
      await p.eval('begin(3); 1'); await into(); await p.until('G.Prologue.scene() === 3 && G.enemies.list.filter((e) => e.alive).length === 3', 20000); await p.eval('G.player.melee = G.weapons.makeMelee("m_basic"); G.weapons.setMelee(); for (const e of G.enemies.list.slice()) G.combat.damageEnemy(e, 1e6, {}); 1'); await p.until("G.Prompt.now() === 'gun'", 6000).catch(() => {}); const g = await J('return [G.Prompt.now(), G.player.meleeMode, G.enemies.list.filter((e) => e.alive).length, G.player.weapons.length, G.Prologue.scene(), G.world.prologue.bars.hall.open];'); check(g[0] === 'gun', `the blade out with none left: 銃に戻す (${JSON.stringify(g)})`); check(await p.until('G.world.prologue.bars.hall.open', 40000).then(() => true, () => false), 'and the way opens by itself in the end');
      // (the chest shut with the vest still in it)
      await p.eval('begin(10); 1'); await into(); await p.eval('G.player.pos.set(65.3, 0.03, 26.2); 1'); await sleep(300); await p.eval('const c = G.world.prologue.chest; G.game.fillChest(c); c.opened = true; 1'); await sleep(700); const k = await J('return [G.Prompt.now(), G.world.prologue.chest.cont && G.world.prologue.chest.cont.items.length];'); check(k[0] === 'chest2' && k[1] === 1, `the chest shut with things left in it: it is pointed at (${JSON.stringify(k)})`);
      // (three falls, and one is set down on the far side; the hook too)
      await p.eval('begin(1); 1'); await into(); await p.until('G.Prologue.scene() === 1', 20000); await p.eval('G.player.pos.set(38, 0.03, 126.7); 1'); await sleep(700); for (let i = 0; i < 3; i++) { await p.eval('G.player.pos.set(44, -11, 126); 1'); await sleep(900); } const x = await J('return +G.player.pos.x.toFixed(1);'); check(x > 46, `three falls: set down over the chasm (${x})`);
      await p.eval('begin(6); 1'); await into(); await p.eval('G.player.pos.set(27, 0.03, 68); 1'); await sleep(600); for (let i = 0; i < 3; i++) { await p.eval('G.player.pos.set(27, -11, 57); G.player.vel.set(0, -3, 0); 1'); await sleep(1100); } check(await p.until('G.Prologue.scene() >= 7', 6000).then(() => true, () => false), 'three falls: set down over the shaft, and on');
      await p.eval('G.Prologue.skip(); 1'); await hall();
    }
    // ---- what a newcomer does wrong; and on from there
    if (want('wrong')) {
      await p.eval('fresh(); begin(1); 1'); await into(); await p.eval('G.player.pos.set(38, 0.03, 126.4); 1'); await sleep(300);
      // (walks off the edge with W held, three times)
      for (let k = 0; k < 3; k++) { await p.eval("G.player.yaw = -Math.PI / 2; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); 1"); await p.until('G.player.pos.y < -3', 8000).catch(() => {}); await p.eval("window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); 1"); await p.until('G.player.pos.y > -0.5 && G.player.grounded', 6000).catch(() => {}); }
      const a = await J('const P = G.player; return [+P.pos.x.toFixed(1), +P.pos.y.toFixed(1), Math.round(P.hp), G.Prompt.now()];'); check((a[0] < 41 || a[0] > 46) && a[1] > -0.5 && a[2] > 0, `three falls into the chasm: on solid ground (${JSON.stringify(a)})`); await onward(1, 'three falls into the chasm');
      await p.eval('begin(6); 1'); await into(); await p.eval('G.player.pos.set(27, -7, 57); G.player.vel.set(0, -5, 0); 1'); await sleep(1500); const s = await J('const P = G.player; return [+P.pos.x.toFixed(1), +P.pos.y.toFixed(1), +P.pos.z.toFixed(1), Math.round(P.hp)];'); check(s[1] > -0.5 && s[3] > 0, `into the shaft: out of it again (${JSON.stringify(s)})`); await onward(6, 'a fall into the shaft');
      // (the trigger held at a wall until nothing is left)
      await p.eval('begin(3); 1'); await into(); await p.eval('G.player.pos.set(63, 0.03, 87); G.player.yaw = -Math.PI / 2; G.player.weapon.mag = 1; 1'); await sleep(200); await p.eval('G.input.mouse[0] = G.input.mpressed[0] = true; 1'); await sleep(500); await p.eval('G.input.mouse[0] = false; 1'); await sleep(200); const m = await J('return [G.player.weapon.mag, G.player.weapon.reloading, G.Prompt.now()];'); check(m[0] === 0 ? m[1] || m[2] === 'reload' : true, `shot dry: リロード is asked for, or it loads by itself (${JSON.stringify(m)})`); await onward(3, 'the magazine shot dry');
      // (turns its back on the ogre the moment it winds up, each time)
      await p.eval('begin(4); 1'); await into(); await onward(4, 'the red circle run from, never looked at', '__b.wits = 0');
      // (a minute of nothing, twice: with nothing to fight, and before a fight)
      await p.eval('begin(1); 1'); await into(); await p.eval('G.game.step(1 / 60, 3600); 1'); await sleep(300); const i = await J('return [G.Prologue.scene(), G.Prompt.now(), !!(G.GuideCard.markOn ? G.GuideCard.markOn() : 1), Math.round(G.player.hp)];'); check(i[0] === 1 && i[1] === 'run' && i[2], `a minute of standing still: what to do still stands there, the way is lit (${JSON.stringify(i)})`); await shot('idle'); await onward(1, 'a minute of standing still');
      await p.eval('begin(5); 1'); await into(); await p.eval('G.game.step(1 / 60, 3600); 1'); await onward(5, 'a minute before the blade');
      // (all the way back to the lift, and forward again)
      await p.eval('begin(4); 1'); await into(); for (const [x, z] of [[60, 87], [82, 95], [81, 118], [30, 127], [12, 128]]) { await p.eval(`G.player.pos.set(${x}, 0.03, ${z}); 1`); await sleep(500); } const b = await J('return [G.Prologue.scene(), G.game.state, Object.values(G.world.prologue.bars).filter((q) => q.open).length];'); check(b[0] === 4 && b[1] === 'playing' && b[2] === 3, `all the way back: the ways behind stand open, nothing is lost (${JSON.stringify(b)})`); await p.eval('G.player.pos.set(43, 0.03, 90.7); 1'); await onward(4, 'all the way back');
      // (thrown through a grille that is still down)
      await p.eval('begin(4); 1'); await into(); await p.eval('G.player.pos.set(27, 0.03, 80); 1'); await sleep(1600); const g = await J('return +G.player.pos.z.toFixed(1);'); check(g > 82.6, `behind a grille that is still down: back before it (${g})`);
      await p.eval('begin(9); 1'); await into(); for (let k = 0; k < 4; k++) { await p.eval("G.player.invulnT = 0; G.combat.damagePlayer(99999, { src: 'melee' }); 1"); await sleep(300); } const d = await J('const P = G.player; return [Math.round(P.hp), !!P.dead, G.game.state];'); check(d[0] > 0 && !d[1] && d[2] === 'playing', `health gone four times over: still standing (${JSON.stringify(d)})`); await onward(9, 'health gone');
      // (the page loaded anew in the middle of it)
      const cp = await J('return G.save.data.guide.prologue;'); await p.close(); await boot(false); const w = await J('return [G.save.data.guide && G.save.data.guide.prologue, G.Prologue.due()];'); check(!!w[0] && w[0].cp === cp.cp && w[1], `the page loaded anew: the place is kept (${JSON.stringify([cp, w])})`);
      await p.eval("document.getElementById('t-enter').click(); 1"); await sleep(600); await goOn(); await into(); await onward(cp.cp, 'the page loaded anew'); await p.eval('G.Prologue.skip(); 1'); await hall();
    }
    // ---- a phone
    if (want('phone')) {
      await p.close(); await boot(true); await p.eval('fresh(); begin(0); 1'); await into(); await sleep(3000); await shot('phone_0');
      const b = await J("const e = document.getElementById('pr-skip'), r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, t = document.elementFromPoint(x, y); return { x, y, on: e.classList.contains('on'), hit: !!t && e.contains(t) };"); check(b.on && b.hit, `the words to pass over it are up and can be pressed (${JSON.stringify(b)})`);
      await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x, y: b.y }] }); await sleep(1500); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await hall(); const w = await J('return where();'); check(w.hall && w.rec.state === 3, `held, it passes over it (${JSON.stringify(w.rec)})`);
    }
    const E = (p.errs || []).filter((e) => !/favicon/.test(e)); check(!E.length, `no errors on the page${E.length ? ': ' + [...new Set(E)].slice(0, 4).join(' | ') : ''}`);
  } catch (e) { console.log('FAIL ' + (e.stack || e)); fails.push(String(e)); await shot('_fail'); }
  if (ch.close) await ch.close(); srv.close();
  console.log(fails.length ? `NG ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
