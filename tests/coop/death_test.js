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
    await h.eval("(() => { const I = G.input, od = I.down; I.down = function (k) { return (k === 'interact' && !!window.RVHOLD) || od.apply(this, arguments); }; const P = G.player, rp = G.Coop.players.get(1); P.pos.set(rp.pos.x + 1.2, rp.pos.y, rp.pos.z); P.vel.set(0, 0, 0); P.invulnT = 9999; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; return 1; })()");
    const rvBar = "(() => { const i = document.querySelector('#coop-rv div i'); return i && document.getElementById('coop-rv').style.display !== 'none' ? parseFloat(i.style.width) || 0 : -1; })()";
    await h.eval('window.RVHOLD = 1; 1');
    await h.until(`${rvBar} >= 40`, 20000);
    check(await h.eval('!!G.ItemAnim.tend && G.ItemAnim.lower > 0.5 && G.ItemAnim.bend > 0.5'), 'getting a teammate up: both hands at it, bent over it, the gun let down');
    await h.eval('window.RVHOLD = 0; 1'); await h.gameFor(1);
    check(await h.eval('!G.ItemAnim.tend && G.ItemAnim.bend < 0.03 && G.ItemAnim.lower < 0.15') && await g.eval('G.player.dead === true'), 'let go half way: the hands, the eye and the gun come back, the teammate still down');
    await h.eval('window.RVHOLD = 1; 1');
    await g.until('G.player.dead === false', 20000);
    await h.eval('window.RVHOLD = 0; 1'); await h.gameFor(1);
    check(await g.eval('G.player.dead === false') && await h.eval('!G.ItemAnim.tend && G.ItemAnim.bend < 0.03 && G.ItemAnim.lower < 0.15'), 'held to the end: the guest stands, nothing of the motion left out');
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
