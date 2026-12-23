'use strict';
// A phone's throws with more than one finger down, and a throw drawn back when the game is stopped:
//   the trigger held while the throwable's button is held: it is drawn back, waits for its own finger, and is thrown by it;
//   the sights' button rolls the flare of 支援砲撃 with one press; a heavy blow leaves the sights' button out;
//   paused with a throwable or the flare drawn back: gone on with, it is back in the hand, not thrown.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9983;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
    await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await p.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
    await p.until("window.G && G.game && G.game.state === 'title' && window.__mobile", 90000); await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until("document.documentElement.classList.contains('m-play')", 90000); await p.running('playing'); await p.gameFor(0.4);
    await p.eval(`(() => { const P = G.player, C = G.combat; G.enemies.clear(); G.game.objective = null; G.game.waves = null; G.Inv.give(P, 'item', 'g_frag', 6); P.grenadeSel = 'g_frag'; P.pitch = 0.1;
      window.__n = () => G.abilities.grenHave('g_frag'); window.__pr = []; const s0 = C.spawnProjectile; C.spawnProjectile = function (o) { if (o) window.__pr.push(o.kind); return s0.apply(this, arguments); }; window.__mobile.layout();
      const st0 = P.stopActions; P.stopActions = function (why) { if (why !== 'start') window.__stop = (window.__stop || '') + ' stop:' + why; return st0.apply(this, arguments); }; return 1; })()`);
    await sleep(500);
    const at = (id) => p.eval(`(() => { const r = document.querySelector("#m-btns .mb[data-id=${id}]").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    const down = new Map();
    const pts = () => [...down].map(([id, q]) => ({ id, x: q[0], y: q[1] }));
    const press = async (id, q) => { down.set(id, q); await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts() }); };
    // (a touchEnd names the finger that goes; the last one, none)
    const lift = async (id) => { const q = down.get(id); down.delete(id); await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: down.size ? [{ id, x: q[0], y: q[1] }] : [] }); };
    const st = () => p.eval("({ w: G.GrenHold.winding(), i: G.GrenHold.idle(), a: G.GrenHold.active(), n: window.__n(), f: G.abilities.flareHeld(), fire: G.input.mouse[0], ads: G.input.mouse[2], at: G.game.state + ' ' + G.game.area + ' ' + Math.round(G.player.hp) + (G.player.dead ? ' dead' : '') + (G.player.meleeMode ? ' melee' : '') + ' ' + Object.keys(G.player.grenades).map((k) => k + G.player.grenades[k]).join(' ') + ' foes' + G.enemies.aliveCount() + ' ' + (G.game.waves ? 'waves' : '') + (window.__stop || '') })");
    const fl = await at('fireL'), nd = await at('nade'), ad = await at('ads');

    // the trigger held with one finger, the throwable's button with another
    await press(1, fl); await sleep(250); check((await st()).fire, 'the left trigger is held');
    const n0 = (await st()).n; await press(2, nd);
    await p.until('G.GrenHold.winding()', 6000).catch(() => {}); await p.gameFor(0.4);
    let s = await st(); check(s.w && s.n === n0, 'the throwable is drawn back while the trigger is held ' + JSON.stringify(s));
    await lift(1); await p.gameFor(0.4); s = await st(); check(s.w && s.n === n0, 'the trigger let go: it is still drawn back ' + JSON.stringify(s));
    await lift(2); await p.until('window.__n() < ' + n0, 5000).catch(() => {}); s = await st(); check(s.n === n0 - 1, 'its own finger let go: thrown ' + JSON.stringify(s));
    await p.gameFor(1); s = await st(); check(!s.fire && s.n === n0 - 1, 'and nothing is left held ' + JSON.stringify(s));
    // the other way round: the throwable's finger first
    await p.eval('G.GrenHold.putAway(true); 1'); await p.gameFor(0.3); const n1 = (await st()).n;
    await press(1, fl); await sleep(200); await press(2, nd); await p.until('G.GrenHold.winding()', 6000).catch(() => {}); await p.gameFor(0.4);
    await lift(2); await p.until('window.__n() < ' + n1, 5000).catch(() => {}); s = await st(); check(s.n === n1 - 1, 'thrown by its own finger with the trigger still held ' + JSON.stringify(s));
    await lift(1); await p.gameFor(1); s = await st(); check(!s.fire && s.n === n1 - 1, 'one thrown, not two ' + JSON.stringify(s));
    await p.eval('G.GrenHold.putAway(true); 1'); await p.gameFor(0.3);
    await press(1, fl); await sleep(150); s = await st(); check(s.fire, 'the trigger fires again after it'); await lift(1); await sleep(150); check(!(await st()).fire, 'and stops');

    // the flare: one press of the sights' button rolls it
    const flare = async () => { await p.eval(`(() => { const s = G.abilities.makeSlot('ult_barrage'); s.cd = 0; G.player.skills[0] = s; G.player.dead = false; window.__pr.length = 0; return 1; })()`); await p.gameFor(0.3); await p.eval("(() => { const k = G.BIND.skill1[0]; for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: k, bubbles: true })); return 1; })()"); await p.until('G.abilities.flareHeld()', 4000).catch(() => {}); await p.gameFor(1.4); };
    await flare(); s = await st(); check(s.f, 'the flare is in the hand ' + JSON.stringify(s));
    await press(3, ad); await sleep(90); await lift(3); await p.until('window.__pr.includes("flare")', 4000).catch(() => {});
    check(await p.eval('window.__pr.filter((k) => k === "flare").length') === 1, 'one press of the sights\' button rolls it');
    await p.until('!G.abilities.flareHeld()', 5000).catch(() => {}); s = await st(); check(!s.f && !s.ads, 'and the sights stay down ' + JSON.stringify(s));

    // paused with one drawn back
    const stop = "(() => { const GM = G.game; GM.state = 'paused'; G.input.locked = true; GM.resume(); return GM.state; })()";
    await p.gameFor(0.5); const n2 = (await st()).n;
    await p.eval('G.GrenHold.toggle(); 1'); await p.until('G.GrenHold.idle()', 4000); await p.eval('G.input.mpressed[0] = true; G.input.mouse[0] = true; 1'); await p.until('G.GrenHold.winding()', 3000).catch(() => {}); await p.gameFor(0.3);
    check((await st()).w, 'drawn back, the button held'); await p.eval(stop); await p.gameFor(0.6); s = await st();
    check(s.i && s.n === n2, 'the game stopped and gone on with: in the hand, not thrown ' + JSON.stringify(s));
    await p.eval('G.GrenHold.putAway(true); 1'); await flare(); await p.eval('G.input.mpressed[0] = true; G.input.mouse[0] = true; 1'); await p.gameFor(0.4); await p.eval(stop); await p.gameFor(0.8); s = await st();
    check(s.f && !(await p.eval('window.__pr.includes("flare")')), 'the flare too ' + JSON.stringify(s));

    // a heavy blow with the sights left up: with the gun again, the button is out and the next press takes them up
    const tap = async (id, q) => { await press(id, q); await sleep(80); await lift(id); await p.gameFor(0.5); };
    await tap(3, ad); await p.until('!G.abilities.flareHeld()', 6000).catch(() => {}); await p.eval('G.player.skills[0] = null; 1'); await p.gameFor(0.5);
    const lit = () => p.eval("({ lit: document.querySelector('#m-btns .mb[data-id=ads]').classList.contains('lit'), up: !!G.input.mouse[2], blade: !!G.player.meleeMode })");
    if ((await lit()).blade) { await p.eval('G.weapons.switchTo(G.player.wIdx); 1'); await p.gameFor(0.8); }
    await tap(3, ad); let l = await lit(); check(l.lit && l.up, 'the sights go up at a press ' + JSON.stringify(l));
    await p.eval('G.player.meleeMode = true; 1'); await p.gameFor(0.3); await tap(3, ad); await p.eval('G.weapons.switchTo(G.player.wIdx); 1'); await p.gameFor(1); l = await lit();
    check(!l.blade && l.lit === l.up, 'after a heavy blow the button says what is so ' + JSON.stringify(l));
    if (!l.up) { await tap(3, ad); l = await lit(); check(l.lit && l.up, 'and the next press takes them up ' + JSON.stringify(l)); }
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 400));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nMTHROW TEST FAILED (${fails.length})` : '\nMTHROW TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
