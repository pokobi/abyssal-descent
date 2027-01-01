'use strict';
// The blows of the guardians (js/fboss_air.js) and of the strong foes (js/hunt_air.js) at one who stays up in the air, two pages: a guest hangs 8 m over
// the floor of each guardian's own hall, the host stands on it nearer by. The mark and the aim are on both pages and at the guest, the hurt is sent to the
// guest and never with such a blow to the host, nothing is left over, no errors; then the same in one area of the elite hunt. Sound off.
//   COOP_PORT=10170 node tests/coop/air_boss_test.js [grave castle ... hunt]      (without names: seven halls that differ, and the hunt)
//   SHOTS=<folder>: pictures of the guest's page, as it is aimed
const fs = require('fs'), path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 10170, SHOTS = process.env.SHOTS || '', want = process.argv.slice(2).length ? process.argv.slice(2) : ['grave', 'castle', 'flooded', 'mine', 'sanctum', 'plant', 'library', 'hunt'];
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), t0 = Date.now();
  const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'A' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const both = (js) => Promise.all([h.eval(js), g.eval(js)]), J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify(${js})`));
    for (const pg of [h, g]) await pg.eval(`G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); window.__draw = ${pg === g && SHOTS ? 1 : 0}; { const r = G.renderer.render; G.renderer.render = function (s, c) { if (window.__draw) return r.apply(this, arguments); if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; } if (!__draw) G.renderer.compile = () => {}; G.Warm = null; 1`);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    // (kept playing, alive and where the test wants them; what is shown is written down)
    await both(`G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__at = null; window.__saw = {}; window.__who = []; setInterval(() => { const GM = G.game, P = G.player; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!P.dead) P.hp = P.stats.maxHp; if (__at) { P.pos.set(...__at); P.vel.set(0, 0, 0); } }, 15);
      { const V = G.FoeMoves.V; for (const k of Object.keys(V)) if (/^(air|ha[A-Z])/.test(k)) { const f = V[k]; V[k] = function () { __saw[k] = (__saw[k] || 0) + 1; if (k === 'airAim') __who.push(arguments[1]); if (k === 'haWind') (__saw.ids = __saw.ids || []).push(arguments[1]); return f.apply(this, arguments); }; } } 1`);
    // (what the host sends out as hurt, and what it takes itself, while such a blow is on)
    await h.eval(`window.__sent = []; window.__mine = 0; window.__air = () => G.bosses.list.concat(G.bosses.active || []).some((b) => b && b.act && (b.act.airB || b.act.k === 'air')); { const n = G.Coop.net, s = n.send; n.send = function (to, m) { if (m && m.t === 'dmg' && __air()) __sent.push([to, m.a]); return s.apply(this, arguments); }; } 1`);
    const go = async (n, kind, field) => {
      await both(`window.__at = null; G.Run.field = () => '${field}'; G.bosses.forArea = () => G.Run.fixedBoss('${field}'); 1`); await g.eval('G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = "playing"; 1');
      await h.eval(`G.game.area = ${n} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.Coop.go(${n}, '${kind}'); 1`);
      await g.until(`G.game.area === ${n} && G.game.stage === '${kind}' && G.Coop.fpOk !== undefined`, 120000);
      for (const pg of [h, g]) await pg.running(null, 120000);
    };
    // the guest up in the air over (x, z), as high as the roof lets them
    const hang = (x, z) => g.eval(`(() => { const w = G.world, f = Math.max(0, w.floorBelow(${x}, 6, ${z})), r = G.Air.roof(new THREE.Vector3(${x}, f, ${z}), 30), u = Math.min(8, r - f - 2.3); window.__at = [${x}, f + u, ${z}]; return u; })()`);
    const stand = (x, z) => h.eval(`(() => { const w = G.world; window.__at = [${x}, Math.max(0, w.floorBelow(${x}, 6, ${z})) + 0.05, ${z}]; return 1; })()`);
    const fresh = () => both('for (const k of Object.keys(__saw)) delete __saw[k]; __who.length = 0; window.__sent && (__sent.length = 0); 1');
    const pic = async (name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await g.eval(`(() => { const b = G.bosses.list.find((q) => q && q.act) || G.bosses.active || G.bosses.list[0], P = G.player, c = b && b.pos; if (c) { const x = c.x - P.pos.x, z = c.z - P.pos.z; P.yaw = Math.atan2(-x, -z); P.pitch = -0.45; } return 1; })()`); await sleep(120); await g.shot(path.join(SHOTS, name + '.png')); };
    for (const f of want.filter((x) => x !== 'hunt')) {
      await go(5, 'boss', f);
      await both('(() => { const w = G.world, x = w.bossGate ? w.bossGate.x : w.W / 2, z = (w.ledgeZ && !w.slideDoor ? w.ledgeZ - 1 : w.arenaD - 2) + 6.5; __at = [x, w.floorBelow(x, 6, z) + 0.05, z]; return 1; })()');
      await h.until('G.world._hallOpen === true', 15000).catch(() => {});
      const c = await J(h, '[G.world.arenaCenter.x, G.world.arenaCenter.z, G.world.arenaD]');
      for (const pg of [h, g]) await pg.eval(`(() => { const w = G.world; __at = [${c[0]}, Math.max(0, w.floorBelow(${c[0]}, 6, ${c[2] - 7})) + 0.05, ${c[2] - 7}]; return 1; })()`);
      await h.until('G.bosses.active && G.game.bossEngaged && G.bosses.active.state === "fight"', 60000); await fresh();
      const up = await hang(c[0] + 2, c[1] + 8); await stand(c[0] - 4, c[1] + 4);
      await g.until('__saw.airAim', 45000).catch(() => {}); await pic(f + '_1'); await g.until('__saw.airLock', 6000).catch(() => {}); await pic(f + '_2');
      await h.until('__sent.some((x) => x[0] === 1)', 30000).catch(() => {}); await sleep(600);
      const a = await J(h, '[__saw, __who, __sent]'), b = await J(g, '[__saw, __who]');
      check(up > 4 && a[0].airAim > 0 && b[0].airAim > 0 && b[0].airLock > 0, `${f}: ${up.toFixed(1)} m up: the mark and the aim on both pages (host ${JSON.stringify(a[0])}, guest ${JSON.stringify(b[0])})`);
      check(b[1].length > 0 && b[1].every((w) => w === 1) && a[2].some((x) => x[0] === 1), `${f}: at the guest and nobody else, who is hurt (${JSON.stringify(a[2].slice(0, 3))}, aimed at ${[...new Set(b[1])]})`);
      await g.eval(`(() => { const w = G.world; __at = [__at[0], Math.max(0, w.floorBelow(__at[0], 6, __at[2])) + 0.05, __at[2]]; return 1; })()`); await sleep(4500);
      const rest = await g.eval('G.Air.marks().length'); check(rest === 0, `${f}: down again, no mark left on the guest's page (${rest})`);
    }
    if (want.includes('hunt')) {
      await go(16, 'elite', 'battlefield'); await both('window.__at = [G.world.spawn.x, G.world.spawn.y + 0.1, G.world.spawn.z]; 1');
      await h.until('G.bosses.list.filter((b) => b && b.hu).length >= 2', 30000); await h.eval('setInterval(() => { G.player.smokeT = 1; }, 100); 1'); await fresh();   // (the host unseen: they go for the guest)
      const p = await J(h, '(() => { const b = G.bosses.list.find((q) => q && q.hu), c = b.pos; for (let r = 7; r >= 3; r -= 0.5) for (let a = 0; a < 6.28; a += 0.2) { const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r; if (G.Hunt.inside(b, x, z)) return [x, z]; } return [c.x + 2, c.z]; })()');
      const up = await hang(p[0], p[1]); await g.until('__saw.haWind', 45000).catch(() => {}); await pic('hunt_1'); await g.until('__saw.haGo', 6000).catch(() => {}); await pic('hunt_2');
      await h.until('__sent.some((x) => x[0] === 1)', 30000).catch(() => {}); await sleep(900);
      const a = await J(h, '[__saw, __who, __sent]'), b = await J(g, '[__saw, __who]');
      check(up > 4 && b[0].airAim > 0 && b[0].airLock > 0 && b[0].haWind > 0 && b[0].haGo > 0 && b[0].haHit > 0 && a[0].haWind > 0, `hunt: the mark, the thing let go and its end on the guest's page (host ${JSON.stringify(a[0])}, guest ${JSON.stringify(b[0])})`);
      check(b[1].every((w) => w === 1) && a[2].some((x) => x[0] === 1), `hunt: at the guest, who is hurt (${JSON.stringify(a[2].slice(0, 3))})`);
    }
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 2).join(' | ').slice(0, 400));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 2).join(' | ').slice(0, 400));
  } catch (e) { fails.push('the test itself'); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(fails.length ? `\nAIR BOSS TEST FAILED (${fails.length})\n  ` + fails.join('\n  ') : '\nAIR BOSS TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
