'use strict';
// 時間逆行 in co-op (2026-12-11): each player's HP is that player's own (the guest's page keeps it and says it every beat), so a rewind
// is cast where it is and the others see what it left:
//   - the guest, hit, rewinds: its HP back to what it was 3 s ago, on its own screen, and the host sees the same figure (the name tag and
//     the team bar read it) - and it stays so (nothing from the host puts the old figure back)
//   - the host, hit, rewinds: the same the other way round
//   - the guest down and raised by a team-mate (K.rise, with half its HP) inside the 3 s: the rewind does not reach into the life before
//     the fall (no full HP from before it)
//   - the way back played out (rewind.js, 0.8 s): the other screen sees the body carried back (its figure moves), the shades of it left
//     down the way and its sound there; the one rewinding is hidden from the host's foes meanwhile (its state's ps 16, as smoke hides)
//     and settles at the end (the HP read after it)
//   node tests/coop/rewind_test.js        (COOP_PORT: the page's port, the browser's is +1000; default 9760)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9760;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'K' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    for (const pg of [h, g]) await pg.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    await sleep(3000);
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    const quiet = `G.ui.clearScreen(); G.game.state = 'playing'; G.game.objective = null; G.game.waves = null;`;
    await h.eval(`${quiet} for (const e of G.enemies.list) if (!e.ally) { e.hp = 0; e.alive = false; } 1`); await g.eval(`${quiet} 1`);
    await sleep(800);
    // one player, at full HP for 3.5 s (the history kept), hit by 40 1 s before it rewinds
    const prep = `${quiet} const P = G.player; G.game.dev = { god: false, speed: 1 }; P.os = 0; P.st = {}; P.invulnT = 0; P.hp = P.stats.maxHp; return P.stats.maxHp;`;
    const hit = `const P = G.player; P.invulnT = 0; G.combat.damagePlayer(40, { src: 'ranged', fixed: true }); return Math.round(P.hp);`;
    const cast = `const P = G.player, A = G.abilities, s = A.makeSlot('rewind'); P.skills[1] = s; s.cd = 0; A.cast(s); return { went: s.cd > 0, hp: Math.round(P.hp), max: Math.round(P.stats.maxHp), on: !!P.rewinding };`;
    const after = `const P = G.player; P.invulnT = 99; G.game.dev = { god: true, speed: 1 }; return { hp: Math.round(P.hp), on: !!P.rewinding };`;
    // a few steps put forward before the hit (so there is a way to go back along)
    const walk = `const P = G.player, f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); const sw = G.abilities.bodyWay(P.pos, f, 0.5); P.pos.copy(sw.pos); return 1;`;
    const look0 = `window.__lk = { g: G.Rewind.stat.start, s: Object.assign({}, G.sfx.rewindStat) }; return 1;`;
    const lookOf = (id) => `const rp = G.Coop.players.get(${id}); return { ghosts: G.Rewind.ghostCount(), run: G.sfx.rewindStat.run - (__lk.s.run || 0), end: G.sfx.rewindStat.end - (__lk.s.end || 0), pos: rp && rp.to ? [rp.to.x, rp.to.z] : null, ps16: rp ? !!(rp.ps & 16) : null };`;
    const seen = (id) => `const rp = G.Coop.players.get(${id}); return rp ? Math.round(rp.hp) : -1;`;
    for (const [who, me, other, otherId] of [['guest', g, h, 1], ['host', h, g, 0]]) {
      await h.eval(`${quiet} for (const e of G.enemies.list) if (!e.ally) { e.hp = 0; e.alive = false; } 1`);
      const mx = await J(me, prep); await sleep(1500);
      for (let i = 0; i < 6; i++) { await J(me, walk); await sleep(250); }
      const hp1 = await J(me, hit); await sleep(1000);
      const hitSeen = await J(other, seen(otherId));
      await J(other, look0);
      const pre = await J(other, lookOf(otherId));
      const r0 = await J(me, cast); await sleep(300);
      const mid = await J(other, lookOf(otherId)); await sleep(900);
      const end = await J(other, lookOf(otherId));
      const r = Object.assign({}, r0, await J(me, after)); await sleep(400);
      const moved = pre.pos && mid.pos && end.pos ? Math.hypot(end.pos[0] - pre.pos[0], end.pos[1] - pre.pos[1]) : 0;
      console.log(`      ${who}: on the other screen - mid ${JSON.stringify(mid)}, end ${JSON.stringify(end)}, moved ${moved.toFixed(2)} m`);
      check(r0.went && r0.on && !r.on, `the ${who}'s rewind plays out (under way as cast, over 1.2 s on)`);
      check(mid.ghosts > 0 && mid.run === 1 && end.end === 1 && moved > 0.5, `the other player sees the ${who}'s shades, hears its sound (start and end once each) and sees its body carried back`);
      if (who === 'guest') check(mid.ps16 === true, `the host's foes lose the guest while it goes back (ps 16)`);
      const back = await J(other, seen(otherId)), still = await J(me, 'return Math.round(G.player.hp);');
      console.log(`      ${who}: max ${mx}, hit to ${hp1} (seen ${hitSeen}), rewound to ${r.hp}, seen ${back}, a moment on ${still}`);
      check(r.went && r.hp === Math.round(mx), `the ${who}'s rewind gives back its HP of 3 s ago (${hp1} -> ${r.hp} of ${mx})`);
      check(back === r.hp, `the other player sees the ${who}'s HP as it rewound to (${back})`);
      check(still === r.hp, `nothing puts the ${who}'s old HP back a moment on (${still})`);
    }
    // the guest down and raised by a team-mate inside the 3 s, with half its HP
    {
      await J(g, prep); await sleep(3500);
      await J(g, `const P = G.player; P.invulnT = 0; G.combat.damagePlayer(P.stats.maxHp * 5, { src: 'ranged', fixed: true }); return P.dead;`);
      await sleep(1000);
      const down = await J(g, 'return G.player.dead;');
      await J(g, 'const P = G.player; G.Coop.rise(P.pos.clone(), P.stats.maxHp * 0.5, false); P.invulnT = 0; return 1;');
      await sleep(600);
      const r = await J(g, cast); await sleep(1200); r.hp = (await J(g, after)).hp;
      console.log(`      guest down ${down}, raised with half, rewound to ${r.hp} of ${r.max}`);
      check(down && r.went && Math.abs(r.hp - r.max * 0.5) <= 1, `down and raised inside the 3 s: the HP from before the fall is not reached (${r.hp} of ${r.max})`);
    }
    const errs = h.errs.concat(g.errs);
    check(!errs.length, `no page errors (${errs.slice(0, 3).join(' | ')})`);
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `COOP REWIND TEST FAILED (${fails.length})` : 'COOP REWIND TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
