'use strict';
// 時間逆行 in co-op (2026-12-11): each player's HP is that player's own (the guest's page keeps it and says it every beat), so a rewind
// is cast where it is and the others see what it left:
//   - the guest, hit, rewinds: its HP back to what it was 3 s ago, on its own screen, and the host sees the same figure (the name tag and
//     the team bar read it) - and it stays so (nothing from the host puts the old figure back)
//   - the host, hit, rewinds: the same the other way round
//   - the guest down and raised by a team-mate (K.rise, with half its HP) inside the 3 s: the rewind does not reach into the life before
//     the fall (no full HP from before it)
//   node tests/coop/rewind_test.js        (COOP_PORT: the page's port, the browser's is +1000; default 9520)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9520;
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
    const cast = `const P = G.player, A = G.abilities, s = A.makeSlot('rewind'); P.skills[1] = s; s.cd = 0; A.cast(s); P.invulnT = 99; G.game.dev = { god: true, speed: 1 }; return { went: s.cd > 0, hp: Math.round(P.hp), max: Math.round(P.stats.maxHp) };`;
    const seen = (id) => `const rp = G.Coop.players.get(${id}); return rp ? Math.round(rp.hp) : -1;`;
    for (const [who, me, other, otherId] of [['guest', g, h, 1], ['host', h, g, 0]]) {
      await h.eval(`${quiet} for (const e of G.enemies.list) if (!e.ally) { e.hp = 0; e.alive = false; } 1`);
      const mx = await J(me, prep); await sleep(3500);
      const hp1 = await J(me, hit); await sleep(1000);
      const hitSeen = await J(other, seen(otherId));
      const r = await J(me, cast); await sleep(1200);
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
      const r = await J(g, cast);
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
