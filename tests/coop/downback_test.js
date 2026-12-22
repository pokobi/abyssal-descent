'use strict';
// One back after a lost line (a reload, or a page closed and opened again): it comes back with the HP the host last heard, and down if it
// was down - lying where it fell, reachable: a teammate can get it up there, it watches the others meanwhile, and the next area brings it
// back. Down when the line was lost and the run gone on to another area since: it comes back up, as everyone does there.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9961;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'B' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    const h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    let g = await ch.page(url('Guest'));
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    const mute = 'G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); 1';
    await h.eval(off); await g.eval(off); await h.eval(mute); await g.eval(mute);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await h.eval('G.game.dev = { god: true, speed: 1 }; 1'); // (the host stays up through it all: the foes of the waves still come)
    await sleep(1500);
    const enter = async (pg) => { await pg.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined && !G.game._warming && !G.game.transitioning', 90000); await pg.eval(off); await pg.eval(mute); };
    const gid = () => g.eval('G.Coop.id');
    // both out of the lift chamber (area 1), on open ground a few metres from its doorway; the foes taken away (no fight to muddle it)
    const clearFoes = "for (const e of G.enemies.list) if (e.alive) { e.alive = false; e.remove && e.remove(); e.removed = true; } 1";
    const outAt = (dx) => `(() => { const R = G.world.arrival, P = G.player; const x = R ? R.cx + ${dx} : G.world.spawn.x + ${dx}, z = R ? R.zo - 5 : G.world.spawn.z - 5, y = R ? R.fy + 0.4 : G.world.spawn.y + 0.4; P.pos.set(x, y, z); P.vel.set(0, 0, 0); G.world.depenetrate(P.pos, P.hw, P.height); return JSON.stringify([+P.pos.x.toFixed(1), +P.pos.y.toFixed(1), +P.pos.z.toFixed(1)]); })()`;
    await h.eval(clearFoes);
    await h.eval(outAt(1.2)); await g.eval(outAt(-1.2));
    await sleep(1500);
    const hit = "G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1";
    const reload = async () => { await g.eval('G.game.debug = true; location.reload(); 1'); await sleep(3000); await enter(g); };

    // 1) up, at a part of its HP: back with that HP, not a full bar
    await g.eval('G.player.hp = Math.round(G.player.stats.maxHp * 0.37); 1');
    const hp0 = await g.eval('G.player.hp');
    await sleep(1500);
    await reload();
    await sleep(800);
    const hp1 = await g.eval('G.player.hp');
    check(Math.abs(hp1 - hp0) <= 2 && !(await g.eval('G.player.dead')), `reloaded while up: back with the HP it had (${hp0} -> ${hp1})`);

    // 2) down: back down, where it fell
    await g.eval(outAt(-1.2)); await sleep(800);
    await g.eval('G.player.revives = 0; 1'); await sleep(800); // (what it carries goes to the host as it changes: the lanterns too)
    await g.eval(hit);
    const fell = JSON.parse(await g.eval('JSON.stringify([G.player.pos.x, G.player.pos.y, G.player.pos.z])'));
    check(await g.eval('G.player.dead === true'), 'the guest fell');
    await h.until(`G.Coop.players.get(${await gid()}).dead === true`, 4000);
    await sleep(1200);
    await reload();
    await sleep(1500);
    const st = JSON.parse(await g.eval("JSON.stringify({ dead: G.player.dead, hp: G.player.hp, p: [G.player.pos.x, G.player.pos.y, G.player.pos.z], inRoom: !!(G.Arrival && G.Arrival.inside(G.player.pos)), spec: getComputedStyle(document.getElementById('coop-spec')).display, specT: document.getElementById('coop-spec').textContent, gs: G.game.state, pl: [...G.Coop.players.values()].map((p) => [p.id, p.dead, p.first, p.name]) })"));
    const away = Math.hypot(st.p[0] - fell[0], st.p[2] - fell[2]);
    check(st.dead === true, `reloaded while down: back down (${JSON.stringify(st)})`);
    check(away < 1.5 && !st.inRoom, `and lying where it fell, not in the lift chamber (${away.toFixed(1)} m off, in the room: ${st.inRoom})`);
    // (a page just loaded has no mouse of its own yet: the pause lies over it till it is clicked, and the line is out of the way of it)
    for (let i = 0; i < 4; i++) { await g.eval("G.game.rewardPending = null; if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } 1"); await sleep(i < 3 ? 700 : 250); } // (nor a boon won in the meantime)
    const sp = JSON.parse(await g.eval("JSON.stringify({ on: getComputedStyle(document.getElementById('coop-spec')).display, t: document.getElementById('coop-spec').textContent, st: G.game.state })"));
    check(sp.on === 'block' && /観戦中/.test(sp.t), `watching the host meanwhile (${JSON.stringify(sp)})`);
    const g2 = await gid();
    await h.until(`G.Coop.players.get(${g2}) && G.Coop.players.get(${g2}).dead === true`, 4000).catch(() => {});
    check(await h.eval(`!!G.Coop.players.get(${g2}) && G.Coop.players.get(${g2}).dead === true`), 'the host sees it down');
    check(await h.eval(`(() => { const m = G.Coop.players.get(${g2}).mk; return !!m && m.classList.contains('down'); })()`), 'with the mark of one down over it');
    // the host walks to it and holds the key (the real key, for the five seconds it takes)
    await h.eval(`(() => { const rp = G.Coop.players.get(${g2}), P = G.player; P.pos.set(rp.pos.x + 1.2, rp.pos.y + 0.1, rp.pos.z); P.vel.set(0, 0, 0); G.world.depenetrate(P.pos, P.hw, P.height); })(); 1`);
    await sleep(500);
    const near = await h.eval(`G.Coop.players.get(${g2}).pos.distanceTo(G.player.pos)`);
    // (the host's page may be the tab behind the guest's after the reload, its game paused - game.js visibilitychange: in play again)
    await h.eval("G.game.rewardPending = null; if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } window.dispatchEvent(new KeyboardEvent('keydown', { code: G.BIND.interact[0], key: 'e', bubbles: true })); 1");
    await g.until('G.player.dead === false', 12000).catch(() => {});
    await h.eval("window.dispatchEvent(new KeyboardEvent('keyup', { code: G.BIND.interact[0], key: 'e', bubbles: true })); 1");
    check(await g.eval('G.player.dead === false && G.player.hp > 0'), `the host got it up where it lay (the host ${near.toFixed(1)} m from it)`);
    await sleep(3400);

    // 3) down again and back down: the next area brings it back
    await g.eval(`G.player.revives = 0; ${hit}`);
    await sleep(1500);
    await reload();
    await sleep(1000);
    check(await g.eval('G.player.dead === true'), 'down and reloaded again: down');
    await h.eval("for (const e of G.enemies.list) if (e.alive) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear' }, 0); } G.game.clearArea(); G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await sleep(800);
    await h.eval("G.Coop.go(2, 'combat'); 1");
    await g.until('G.game.area === 2 && !G.game._warming && !G.game.transitioning', 20000);
    await sleep(800);
    check(await g.eval('G.player.dead === false && G.player.hp > 1'), 'the next area brings it back');
    await h.until('!G.game._warming && !G.game.transitioning', 10000);
    await h.eval("G.game.rewardPending = null; if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } 1");
    await h.eval(clearFoes);
    await sleep(3400);

    // 4) down, the page closed; the run goes on to the next area without it; opened again: up, as everyone is in a new area
    await g.eval(`G.player.revives = 0; ${hit}`);
    await sleep(1500);
    await g.close();
    await sleep(9500);
    check(await h.eval('G.Coop.players.size') === 1, 'the guest dropped out');
    await h.eval("for (const e of G.enemies.list) if (e.alive) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear' }, 0); } G.game.clearArea(); G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await sleep(800);
    await h.eval("G.Coop.go(3, 'combat'); 1");
    await h.until('G.game.area === 3 && !G.game._warming && !G.game.transitioning', 20000);
    await h.eval(clearFoes); // (none of them at the one coming in: its health is looked at)
    await sleep(1000);
    g = await ch.page(url('Guest'));
    await enter(g);
    await sleep(1500);
    check(await g.eval('G.game.area') === 3, 'back in, in the area the host is in');
    check(await g.eval('G.player.dead === false && G.player.hp > 1'), `down when it left, back in a later area: up (${await g.eval('JSON.stringify([G.player.dead, G.player.hp])')})`);
    await sleep(1000);
    check(!h.errs.length && !g.errs.length, 'no errors ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nDOWNBACK TEST FAILED (${fails.length})` : '\nDOWNBACK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
