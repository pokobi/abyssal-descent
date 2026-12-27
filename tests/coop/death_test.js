'use strict';
// Falling in co-op: a lantern is burned by your own hand (the key) -> up again where you stood, and until then you stay down;
// no lantern -> out until the next area; everyone out -> the run ends for all.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8831;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=40&jit=20', room = 'D' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();   // (the page's boot first: a busy machine can take long over it, and the room is joined meanwhile)
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await sleep(1500);
    const hit = "G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.player.invulnT = 0; G.player.buffs.clear && 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1";
    await g.eval(`G.player.revives = 1; ${hit}`);
    check(await g.eval('G.player.dead === true && G.game.state === "playing"'), 'the guest fell and the world goes on');
    await h.until('G.Coop.players.get(1).dead === true', 4000);
    // (the lantern is not burned by itself any more: down, the guest waits until it burns one by its own hand)
    await sleep(3600);
    check(await g.eval('G.player.dead === true && G.player.revives === 1'), 'with a lantern left the guest stays down until it chooses');
    await g.eval("window.dispatchEvent(new KeyboardEvent('keydown', { code: G.BIND.interact[0], key: 'e', bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: G.BIND.interact[0], key: 'e', bubbles: true })); 1");
    await g.until('G.player.dead === false', 8000);
    check(await g.eval('G.player.dead === false'), 'the key burns the lantern');
    check(await g.eval('G.player.revives === 0 && G.player.hp > 1'), 'a lantern brought the guest back where they stood');
    await sleep(3400);
    await g.eval(hit);
    await sleep(4000);
    check(await g.eval('G.player.dead === true'), 'without a lantern the guest stays down');
    await h.eval("for (const e of G.enemies.list) if (e.alive) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear' }, 0); } G.game.clearArea(); G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await sleep(800);
    await h.eval("G.Coop.go(2, 'combat'); 1");
    await g.until('G.game.area === 2', 15000);
    check(await g.eval('G.player.dead === false && G.player.hp > 1'), 'the next area brings the guest back');
    await sleep(3400);
    // a teammate's hand (team.js, itemanim.js IA.tend): held beside the one down, both hands go to it and the gun is let down; let go half
    // way, the hands, the bent eye and the gun come back; held to the end, the guest stands and nothing of it is left out. (The key held
    // is stood for by window.RVHOLD: a page whose frames stop for a moment lets go of its real keys, and one of the two always does)
    await g.eval(`G.player.revives = 0; ${hit}`);
    await h.until('G.Coop.players.get(1).dead === true', 6000);
    // (the tone is counted, not heard: the sound's context made on both pages, the volume at 0)
    for (const pg of [h, g]) await pg.eval('try { G.sfx.init(); } catch (e) { /* no sound */ } 1');
    await g.gameFor(1.2);
    check(await g.eval("G.Post.set.sat < 0.4 && document.documentElement.classList.contains('coop-down')"), 'down: the world greyed for the one down');
    await h.eval("(() => { const I = G.input, od = I.down; I.down = function (k) { return (k === 'interact' && !!window.RVHOLD) || od.apply(this, arguments); }; const P = G.player, rp = G.Coop.players.get(1); P.pos.set(rp.pos.x + 1.2, rp.pos.y, rp.pos.z); P.vel.set(0, 0, 0); P.invulnT = 9999; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; return 1; })()");
    // (the bar: how far it is filled, in %; -1 not shown)
    const rvBar = "(() => { const r = document.getElementById('coop-rv'), i = r && r.querySelector('.rv-f'); return i && r.style.display !== 'none' ? (parseFloat((i.style.transform || '').replace('scaleX(', '')) || 0) * 100 : -1; })()";
    // (where it stands and what it says: its top against the screen's height, its width, the bar's own height, the line, its class)
    const rvLook = "(() => { const r = document.getElementById('coop-rv'); if (!r || r.style.display === 'none') return null; const b = r.getBoundingClientRect(), f = r.querySelector('.rv-b').getBoundingClientRect(); return { y: b.top / innerHeight, w: b.width, ww: innerWidth, bh: f.height, t: r.textContent, c: r.className }; })()";
    const tone = "JSON.stringify([G.sfx.holdOn(), G.sfx.holdStat])";
    // (the area's foes stand still from here: a blow that throws the helper more than an arm's length off, or its own fall, breaks off the
    // revive, as it should - and it is the hold that is looked at here)
    await h.eval('G.player.hp = G.player.stats.maxHp; setInterval(() => { if (!G.player.dead) G.player.hp = G.player.stats.maxHp; for (const e of G.enemies.list) if (!e._still) { e._still = 1; e.update = () => {}; } }, 50); 1');
    const helper = async () => console.log('  the helper: ' + await h.eval("(() => { const P = G.player, rp = G.Coop.players.get(1); return JSON.stringify({ st: G.game.state, d: +rp.pos.distanceTo(P.pos).toFixed(2), gdead: rp.dead, dead: P.dead, down: G.input.down('interact'), blocked: P.handsBlocked(), keep: Object.keys(P.st || {}).join('+'), hp: P.hp, t: +G.game.time.toFixed(1), bar: document.getElementById('coop-rv').textContent, cls: document.getElementById('coop-rv').className }); })()"));
    // (looked at on a screen of a player's size: the tests' own window is some 200 px high, and the HUD is laid out for 540 and more)
    for (const p of [h, g]) await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await sleep(400);
    await h.eval('window.RVHOLD = 1; 1');
    try { await h.until(`${rvBar} >= 40`, 20000); } catch (e) { await helper(); throw e; }
    check(await h.eval('!!G.ItemAnim.tend && G.ItemAnim.lower > 0.5 && G.ItemAnim.bend > 0.5'), 'getting a teammate up: both hands at it, bent over it, the gun let down');
    // the bar both see: under the crosshair, wide, a tall bar, who and how far
    await g.until(`${rvBar} >= 20`, 6000);
    const lh = await h.eval(rvLook), lg = await g.eval(rvLook);
    console.log('     bar (helper / down):', JSON.stringify(lh), JSON.stringify(lg));
    // (under the crosshair, not down at the band; some 30% of the screen across - no narrower than 300 px on a small one; a 14 px bar)
    const placed = (l) => !!l && l.y > 0.53 && l.y < 0.7 && l.w >= Math.min(0.24 * l.ww, 300) && l.bh >= 12;
    check(placed(lh) && /Guest を蘇生中\s*\d+%/.test(lh.t), 'the helper sees a wide bar under the crosshair: whom it gets up and how far');
    check(placed(lg) && /Host が蘇生中\s*\d+%/.test(lg.t), 'the one down sees the same bar: who gets it up and how far');
    // the colour coming back as it goes, and the high tone heard on both sides
    const satNow = await g.eval('G.Post.set.sat');
    check(satNow > 0.4 && satNow < 0.95, 'the colour comes back to the one down as it is got up (' + satNow.toFixed(2) + ')');
    const th = JSON.parse(await h.eval(tone)), tg = JSON.parse(await g.eval(tone));
    check(th[0] && tg[0], 'a tone holds on both sides while it goes on ' + JSON.stringify([th, tg]));
    await h.eval('window.RVHOLD = 0; 1');
    // let go half way: red on both, the tone cut on both, the colour draining again
    await h.until(`(document.getElementById('coop-rv').className || '').includes('fail')`, 3000);
    await g.until(`(document.getElementById('coop-rv').className || '').includes('fail')`, 3000);
    check(true, 'let go half way: the bar goes red on both sides');
    await h.gameFor(1);
    const th2 = JSON.parse(await h.eval(tone)), tg2 = JSON.parse(await g.eval(tone));
    check(!th2[0] && !tg2[0] && th2[1].ends > th[1].ends && tg2[1].ends > tg[1].ends, 'let go half way: the tone stops on both sides ' + JSON.stringify([th2, tg2]));
    check(await h.eval('!G.ItemAnim.tend && G.ItemAnim.bend < 0.03 && G.ItemAnim.lower < 0.15') && await g.eval('G.player.dead === true'), 'let go half way: the hands, the eye and the gun come back, the teammate still down');
    await g.until('G.Post.set.sat < 0.4', 4000);
    check(true, 'let go half way: the colour drains from the one down again');
    await h.eval('window.RVHOLD = 1; 1');
    // (five seconds of the game's own time, however slow the two pages go; what the helper's hands were at is said if it does not come)
    const up = await (async () => { for (let i = 0; i < 60; i++) { await h.gameFor(0.2); if (await g.eval('G.player.dead === false')) return true; } return false; })();
    if (!up) await helper();
    check(up, 'held on, the teammate stands up again');
    await h.eval('window.RVHOLD = 0; 1');
    let back = false; try { back = !!(await g.until("G.Post.set.sat === 1 && !document.documentElement.classList.contains('coop-down')", 1500)); } catch (e) { /* checked below */ }
    const lg2 = await g.eval(rvLook);
    check(back && !!lg2 && /done/.test(lg2.c) && /Host に蘇生された/.test(lg2.t), 'held to the end: the one up sees the bar full and lit, its colour all back at once ' + JSON.stringify(lg2));
    await h.gameFor(1);
    check(await g.eval('G.player.dead === false') && await h.eval('!G.ItemAnim.tend && G.ItemAnim.bend < 0.03 && G.ItemAnim.lower < 0.15'), 'held to the end: the guest stands, nothing of the motion left out');
    const th3 = JSON.parse(await h.eval(tone)), tg3 = JSON.parse(await g.eval(tone));
    check(!th3[0] && !tg3[0] && th3[1].ok >= 1 && tg3[1].ok >= 1, 'held to the end: the tone rings out on both sides and stops ' + JSON.stringify([th3, tg3]));
    await h.gameFor(1.5);
    check(await h.eval(rvBar) === -1 && await g.eval(rvBar) === -1, 'the bar goes from both screens after a moment');
    await sleep(3400);
    // everyone down, a lantern left: nobody can get anybody up - after a moment the one with the most burns one by itself
    await h.eval(`G.player.revives = 1; ${hit}`);
    await g.eval(`G.player.revives = 2; ${hit}`);
    await g.until('G.player.dead === false', 12000);
    check(await g.eval('G.player.revives === 1') && await h.eval('G.player.dead === true && G.player.revives === 1'), 'everyone down: the one with the most lanterns burns one, the other keeps its own');
    await sleep(3400);
    await h.eval('G.player.revives = 0; 1');
    await g.eval(`G.player.revives = 0; ${hit}`);
    await g.until("document.getElementById('coop-back').textContent.includes('全滅')", 8000);
    await h.until("document.getElementById('coop-back').textContent.includes('全滅')", 8000);
    check(true, 'everyone down ends the run on both sides');
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 3).join(' | '));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 3).join(' | '));
    check(await g.eval("localStorage.getItem('abyssal_descent_coop_v1') === null && !!localStorage.getItem('abyssal_descent_save_v1')"), 'co-op writes the one save, no key of its own');
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nDEATH TEST FAILED (${fails.length})` : '\nDEATH TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
