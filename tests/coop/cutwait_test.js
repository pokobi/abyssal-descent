'use strict';
// The last one up is cut off while the other lies down with no lantern, in a real shared run of two pages (js/coop/back.js K.holdWipe): the run is
// held, the one down reads whom it waits for and how long still, and a short press of the key gives up nothing; the other comes back by itself,
// gets the first one up by its own hand, and the run goes on. A third comes in; two down, the one up cut off for good: one gives the wait up
// by a hold of the key and the run stands, the other reads who has; the other as well: the run is over for both.
// (Every other case, and the two minutes: cutwait_check.js, without a browser.)
//   SHOTS=<folder>: the screen of the one down, saved there - the time left, the key held, one has given up (COOP_W=1920 COOP_H=1080)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9967, SHOTS = process.env.SHOTS || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  let h, g, t;
  try {
    const q = '&local=1&lat=30&jit=10', room = 'W' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    g = await ch.page(url('Guest')); await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const mute = 'G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); ', off = 'G._render0 = G._render0 || G.renderer.render; G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.Coop.noBack = true; 1';
    await h.eval(mute + off); await g.eval(mute + off);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    const still = 'G.game.debug = true; G.game.dev = { god: true, speed: 1, freeze: true }; for (const e of G.enemies.list) if (e.alive) { e.alive = false; e.remove && e.remove(); e.removed = true; } 1';
    const play = "G.game.rewardPending = null; if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } 1";
    const outAt = (dx) => `(() => { const R = G.world.arrival, P = G.player; P.pos.set(R ? R.cx + ${dx} : G.world.spawn.x + ${dx}, R ? R.fy + 0.4 : G.world.spawn.y + 0.4, R ? R.zo - 5 : G.world.spawn.z - 5); P.vel.set(0, 0, 0); G.world.depenetrate(P.pos, P.hw, P.height); return 1; })()`;
    for (const pg of [h, g]) await pg.eval(still); await h.eval(outAt(1.2)); await g.eval(outAt(-1.2)); await sleep(1200);
    const fall = `G.game.dev = { god: false, speed: 1, freeze: true }; ${play}; G.player.revives = 0; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); G.player.dead`;
    const key = (type) => `window.dispatchEvent(new KeyboardEvent('${type}', { code: G.BIND.interact[0], key: 'e', bubbles: true })); 1`;
    const spec = "(() => { const e = document.getElementById('coop-spec'), b = e && e.getBoundingClientRect(); return JSON.stringify(e && getComputedStyle(e).display !== 'none' ? { t: e.innerText.replace(/\\s+/g, ' ').trim(), own: !!document.getElementById('coop-dw'), in: b.left >= 0 && b.right <= innerWidth && b.top >= 0 } : { t: '' }); })()";
    const shot = async (n) => { if (SHOTS) await h.shot(path.join(SHOTS, `cutwait_${n}.png`)); };
    // (a window of a PC: the tests' own is 480 across, less than the line is wide)
    for (const pg of [h, g]) await pg.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    const sees = async (pg) => JSON.parse(await (pg || h).eval(spec)), live = () => h.eval('G.Coop.live === true');

    check(await h.eval(fall) === true, 'the host is down, no lantern left');
    await g.until('G.Coop.players.get(0).dead === true', 6000);
    const drawn = async (on) => { if (!SHOTS) return; await h.eval(on ? 'G.renderer.render = G._render0; 1' : 'G.renderer.render = () => {}; 1'); if (on) await h.frames(10); };
    await drawn(true);
    await g.eval('window.__old = 1; G.Coop.net.onleave(0); 1');
    await h.until("G.Coop.players.size === 1 && !!document.getElementById('coop-dw')", 6000).catch(() => {});
    await h.eval(play); await sleep(600);
    const s1 = await sees(); check(await live() && s1.own && s1.in && /^Guest の接続を待っている ?(?:2:00|1:[45]\d) ?\S+ ?長押しで諦める$/.test(s1.t), `the guest's line cut: held, on the screen ${JSON.stringify(s1)}`);
    await shot('1_time');
    // (the picture of the hold is of a bar held at three fifths: taking one can last longer than the whole hold)
    if (SHOTS) { await h.eval("window.__dwb = G.Coop.downWaitBar; G.Coop.downWaitBar = (b) => { const f = b.querySelector('.dw-f'); if (f) f.style.transform = 'scaleX(0.6)'; }; 1"); await h.frames(4); await shot('2_hold'); await h.eval('G.Coop.downWaitBar = __dwb; 1'); }
    await h.eval(key('keydown')); await sleep(600);
    const bar = JSON.parse(await h.eval("(() => { const b = document.querySelector('#coop-dw .dw-b'), f = b && b.firstElementChild, B = b && b.getBoundingClientRect(), F = f && f.getBoundingClientRect(); return JSON.stringify(b ? [B.width, B.height, F.width, F.height].map((v) => +v.toFixed(1)) : null); })()"));
    await h.eval(key('keyup')); check(bar && bar[0] > 40 && bar[1] >= 3 && bar[2] > bar[0] * 0.1 && bar[2] < bar[0] && bar[3] >= 3, `how far the hold is shows as a bar (${bar})`); await drawn(false);
    await sleep(1500); check(await live() && (await sees()).own, 'a short press gives up nothing');

    await g.until("!window.__old && window.G && G.Coop && G.Coop.live && G.game.run && G.Coop.fpOk !== undefined && !G.game._warming && !G.game.transitioning", 100000);
    await g.eval(mute + off); await g.eval(still); await g.running(); await h.eval(play); await sleep(800);
    const s2 = await sees(); check(await live() && !s2.own && /観戦中/.test(s2.t), `it is back by itself: the run goes on, and it is watched ${JSON.stringify(s2)}`);
    check(await g.eval('G.player.dead === false && G.Coop.players.get(0).dead === true'), 'up itself, and it sees the host lying there');
    await g.eval("(() => { const rp = G.Coop.players.get(0), P = G.player; P.pos.set(rp.pos.x + 1.2, rp.pos.y + 0.1, rp.pos.z); P.vel.set(0, 0, 0); G.world.depenetrate(P.pos, P.hw, P.height); return 1; })()"); await sleep(600);
    await g.eval(play); await g.eval(key('keydown')); await h.until('G.player.dead === false', 15000).catch(() => {}); await g.eval(key('keyup'));
    check(await h.eval('G.player.dead === false && G.player.hp > 0') && await live(), 'it gets the host up by its own hand');
    await sleep(1500); check(await live() && await g.eval('G.Coop.live && G.game.state === "playing"') && (await sees()).t === '', 'and the run goes on for both');

    t = await ch.page(url('Third')); await t.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false }); await t.until('window.G && G.Coop && G.Coop.live && G.Coop.players.size === 3 && G.game.run && G.Coop.fpOk !== undefined && !G.game._warming && !G.game.transitioning', 100000);
    await t.eval(mute + off); await t.eval(still); await t.running(); await t.eval(outAt(0)); await sleep(1500);
    check(await t.eval(fall) === true && await h.eval(fall) === true, 'the third one and the host down, the guest up'); await g.until('[...G.Coop.players.values()].filter((p) => p.dead).length === 2', 6000);
    await drawn(true); await g.eval('G.Coop.net.onleave(0); 1'); await h.until('G.Coop.players.size === 2', 6000); await g.close();
    for (const pg of [h, t]) { await pg.until("!!document.getElementById('coop-dw')", 6000).catch(() => {}); await pg.eval(play); } await sleep(600);
    const a1 = await sees(), a2 = await sees(t); check(await live() && [a1, a2].every((q) => q.own && q.in && /^Guest の接続を待っている/.test(q.t) && /長押しで諦める$/.test(q.t)), `cut off for good: both wait for it ${JSON.stringify([a1.t, a2.t])}`);
    await t.eval(key('keydown')); await sleep(2100); await t.eval(key('keyup')); await sleep(700); await shot('3_one_gave_up'); await drawn(false);
    const b1 = await sees(), b2 = await sees(t); check(await live() && b1.in && /長押しで諦める ?諦めた 1\/2 Third$/.test(b1.t) && /諦めた 1\/2 Third$/.test(b2.t) && !/長押し/.test(b2.t), `one has given up: the run stands, both read who ${JSON.stringify([b1.t, b2.t])}`);
    await sleep(3000); check(await live() && await t.eval('G.Coop.live'), 'and goes on standing');
    const over = "G.Coop.live === false && /全滅/.test(document.getElementById('coop-back').innerText)";
    await h.eval(key('keydown')); for (const pg of [h, t]) await pg.until(over, 6000).catch(() => {}); await h.eval(key('keyup'));
    check(await h.eval(over) && await t.eval(over), 'both have: the run is over, for both');
    check(!h.errs.length && !g.errs.length && !t.errs.length, 'no errors ' + h.errs.concat(g.errs, t.errs).slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nCUTWAIT TEST FAILED (${fails.length})` : '\nCUTWAIT TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
