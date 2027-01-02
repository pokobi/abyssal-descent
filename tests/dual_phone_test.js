'use strict';
// 両手撃ち on a phone, with real touches: a thumb on each trigger fires both guns while a third finger turns the view; the sights' button is the left
// gun's trigger; the flick up on the gun's sign: one gun in both hands, the button aims again; lifted, nothing fires on.
const path = require('path'), { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9897; process.env.COOP_W = '844'; process.env.COOP_H = '390';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`), J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`) || 'null');
    await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await p.until("window.G && G.game && G.game.state === 'title' && window.__mobile", 90000); await p.booted(150000);
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.Classes.last = () => 'assault'; G.game.startRun({ id: 'normal', lv: 0 }, 0, { cls: 'assault' }); G.game.dev = { god: true, speed: 1, freeze: true }; 1");
    await p.until("document.documentElement.classList.contains('m-play')", 60000); await p.running('playing', 90000); await p.gameFor(0.5);
    await p.eval("window.__n = [0, 0]; { const W = G.weapons, f = W.shoot; W.shoot = function () { __n[G.Dual.side() === 'L' ? 1 : 0]++; return f.apply(this, arguments); }; } setInterval(() => { for (const w of G.Dual.all()) if (w.mag < 8 && !window.__low) w.mag = 30; }, 50); 1");
    const at = (id) => J(`const b = document.querySelector('${id}').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];`), F = (type, pts) => p.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) }), n = async () => { const r = await J('const a = __n; window.__n = [0, 0]; return a;'); return r; };
    const fire = await at('#m-btns .mb[data-id=fire]'), fl = await at('#m-btns .mb[data-id=fireL]'), ads = await at('#m-btns .mb[data-id=ads]'), gun = await at('#m-gun'); let r;
    await F('touchStart', [[1, ...fire]]); await sleep(700); await F('touchEnd', []); await sleep(200); r = await n(); check(r[0] > 1 && r[1] === 0, 'the trigger: the right gun ' + r);
    await F('touchStart', [[1, ...ads]]); await sleep(700); await F('touchEnd', []); await sleep(200); r = await n(); check(r[0] === 0 && r[1] > 1, "the sights' button: the left gun " + r);
    await F('touchStart', [[1, ...fl]]); await sleep(700); await F('touchEnd', []); await sleep(200); r = await n(); check(r[0] === 0 && r[1] > 1, 'the trigger at the left: the left gun ' + r);
    const y0 = await p.eval('G.player.yaw'); await F('touchStart', [[1, ...fl]]); await F('touchStart', [[1, ...fl], [2, ...fire]]); await F('touchStart', [[1, ...fl], [2, ...fire], [3, 560, 120]]); for (let i = 1; i <= 8; i++) { await F('touchMove', [[1, ...fl], [2, ...fire], [3, 560 + i * 8, 120]]); await sleep(80); } const y1 = await p.eval('G.player.yaw');
    r = await n(); check(r[0] > 1 && r[1] > 1 && Math.abs(y1 - y0) > 0.02, `two fingers fire both, a third turns the view (${r}, ${(y1 - y0).toFixed(2)})`); await F('touchEnd', []); await sleep(150); await n(); await sleep(700); r = await n(); check(r[0] + r[1] === 0, 'lifted: nothing fires on ' + r);
    await F('touchStart', [[1, ...fire], [2, ...ads]]); await sleep(300); await F('touchEnd', [[2, ...ads]]); await sleep(150); await n(); await sleep(500); r = await n(); check(r[0] > 1 && r[1] === 0, 'the left one lifted, the right fires on ' + r); await F('touchCancel', []); await sleep(150); await n(); await sleep(500); r = await n(); check(r[0] + r[1] === 0, 'the touch taken by the system: both stop ' + r);
    r = await J("const e = document.querySelector('#m-btns .mb[data-id=ads]'); return [e.classList.contains('lf'), e.querySelector('.n') && e.querySelector('.n').textContent, document.querySelector('#m-btns .mb[data-id=fireL]').classList.contains('lf')];"); check(r[0] && +r[1] > 0, 'the left buttons look like its trigger ' + JSON.stringify(r));
    const flick = async () => { await F('touchStart', [[1, ...gun]]); await sleep(40); await F('touchMove', [[1, gun[0], gun[1] - 40]]); await sleep(40); await F('touchEnd', []); await sleep(700); };
    await flick(); r = await J('return [G.Dual.one(), G.Dual.on()];'); check(r[0] && !r[1], 'a flick up on the sign of the gun: one in both hands ' + r);
    await n(); await F('touchStart', [[1, ...ads]]); await sleep(120); await F('touchEnd', []); await sleep(600); r = [await p.eval('G.weapons.adsT'), ...await n()]; check(r[0] > 0.5 && r[2] === 0, 'its sights again by the button ' + r); await F('touchStart', [[1, ...ads]]); await sleep(60); await F('touchEnd', []); await sleep(400);
    await flick(); r = await J('return [G.Dual.on(), G.weapons.adsT < 0.3];'); check(r[0], 'once more: two ' + r);
    await p.eval("window.__low = 1; for (const w of G.Dual.all()) w.mag = 2; 1"); await F('touchStart', [[1, ...fl], [2, ...fire]]); await sleep(1500); r = await J('return G.Dual.all().map((w) => !!w.reloading);'); for (let i = 0; i < 7; i++) { await sleep(600); console.log('     ' + await p.eval("JSON.stringify([G.Dual.all().map((w) => [w.mag, w.reloading ? +w.reloadT.toFixed(2) : 0]), G.input.mouse.slice(0, 3), G.game.state, __n, G.Dual.on(), +G.game.time.toFixed(1), G.player.sprinting])")); } await F('touchEnd', []); await sleep(100); const sh = await n(); check(r.some(Boolean) && sh[0] > 3 && sh[1] > 3, `both fired dry with the fingers down: loaded one after the other, both fire on (${r}, ${sh})`);
    for (const [k, v] of [['autoFire', true], ['aimAssist', true]]) { const has = await p.eval(`'${k}' in G.save.data.settings`); if (has) console.log('     a setting ' + k); }
    const er = p.errs || []; check(!er.length, 'no errors ' + er.slice(0, 3).join(' | ').slice(0, 400));
  } catch (e) { check(false, 'threw: ' + e.message.slice(0, 500)); } finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `${fails.length} failed` : 'all ok'); process.exit(fails.length ? 1 : 0);
})();
