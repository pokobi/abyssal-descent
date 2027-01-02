'use strict';
// The blows of the guardians (js/fboss_air.js) and of the strong foes (js/hunt_air.js) at one who stays up in the air, two pages: a guest hangs 8 m over
// the floor of each guardian's own hall, the host stands on it nearer by. The mark and the aim are on both pages and at the guest, the hurt is sent to the
// guest and never with such a blow to the host (a shot strikes on the page of the one it is for: there it is counted), nothing is left over, no errors; then the same in one area of the elite hunt. Sound off.
// What a guardian throws (js/fboss_throw.js) has no mark: for those the thing is in its hand, and flies, on the guest's page too. Each that has both does first the one, then the other.
//   COOP_PORT=10170 node tests/coop/air_boss_test.js [grave castle ... hunt]      (without names: seven halls that differ, and the hunt)
//   SHOTS=<folder>: pictures of the guest's page, as it is aimed
const fs = require('fs'), path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 10170, SHOTS = process.env.SHOTS || '', want = process.argv.slice(2).length ? process.argv.slice(2) : ['grave', 'castle', 'flooded', 'mine', 'sanctum', 'plant', 'library', 'hunt'];
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), t0 = Date.now();
  const pages = [], fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    // (a page that goes away on its own says why, for the one after it: the line, the picture's context, the memory)
    const BYE = `addEventListener('pagehide', () => { try { const K = window.G && G.Coop, m = performance.memory; sessionStorage.setItem('__bye', JSON.stringify({ t: Math.round(performance.now() / 1000), state: G.game.state, area: G.game.area, role: K && K.role, cut: K && K._cut ? (K._cut.title || 1) : 0, leaving: !!(K && K._leaving), back: sessionStorage.getItem('abyss_coop_back'), lost: G.renderer.getContext().isContextLost(), mb: m && Math.round(m.usedJSHeapSize / 1048576) })); } catch (e) { sessionStorage.setItem('__bye', String(e)); } });`;
    const q = '&local=1&lat=30&jit=10', room = 'A' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`, BYE);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000); pages.push(['host', h], ['guest', g]);
    const both = (js) => Promise.all([h.eval(js), g.eval(js)]), J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify(${js})`));
    // (a page that draws keeps its shaders made ahead, as in play: made one by one as they are first drawn they held it up for 9 s, and the host lets one go it hears nothing from for 8)
    for (const pg of [h, g]) await pg.eval(`G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); window.__draw = ${pg === g && SHOTS ? 1 : 0}; { const r = G.renderer.render; G.renderer.render = function (s, c) { if (window.__draw) return r.apply(this, arguments); if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; } if (!__draw) { G.renderer.compile = () => {}; G.Warm = null; } 1`);
    await both('window.__warns = []; { const w = console.warn; console.warn = function (...a) { if (/^coop/.test(a[0])) __warns.push(Math.round(performance.now() / 1000) + " " + a[0]); return w.apply(this, a); }; } 1');
    // (what held the guest's page up for a second and more: the whole of it, one draw of it with the shaders it had to make, a picture taken)
    await g.eval(`window.__stall = []; { const note = (...a) => { __stall.push([Math.round(performance.now() / 1000)].concat(a)); sessionStorage.setItem('__stall', JSON.stringify(__stall.slice(-12))); }; let l = performance.now(); setInterval(() => { const n = performance.now(); if (n - l > 1000) note('page', Math.round(n - l)); l = n; }, 50); const R = G.renderer, f = R.render; R.render = function () { const t = performance.now(), p = R.info.programs.length, r = f.apply(this, arguments), d = performance.now() - t; if (d > 500) note('draw', Math.round(d), p + '>' + R.info.programs.length, R.info.programs.slice(p).map((x) => x.name).join(), 'area ' + G.game.area + ' ' + G.game.stage + (G.bosses.active && G.bosses.active.act && G.bosses.active.act.airB ? ' air' : '')); return r; }; } 1`);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    // (kept playing, alive and where the test wants them; what is shown is written down)
    await both(`G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__at = null; window.__saw = {}; window.__who = []; setInterval(() => { const GM = G.game, P = G.player; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!P.dead) P.hp = P.stats.maxHp; if (__at) { P.pos.set(...__at); P.vel.set(0, 0, 0); } }, 15);
      { const V = G.FoeMoves.V; for (const k of Object.keys(V)) if (/^(air|h[at][A-Z])/.test(k)) { const f = V[k]; V[k] = function () { __saw[k] = (__saw[k] || 0) + 1; if (k === 'airAim') __who.push(arguments[1]); if (k === 'haWind') (__saw.ids = __saw.ids || []).push(arguments[1]); return f.apply(this, arguments); }; } } 1`);
    // (a blow at the guest runs on the host in the guest's place, G.Coop.swap: that is the guest's hurt, sent on, and none of the host's)
    // (what the host sends out as hurt, and what it takes itself, while such a blow is on)
    await h.eval(`window.__sent = []; window.__mine = 0; window.__air = () => G.bosses.list.concat(G.bosses.active || []).some((b) => b && b.act && (b.act.airB || b.act.k === 'air')); { const n = G.Coop.net, s = n.send; n.send = function (to, m) { if (m && m.t === 'dmg' && __air()) __sent.push([to, m.a]); return s.apply(this, arguments); }; } 1`);
    // (what strikes the guest on its own page; what of a throw it sees in the hand and in the air)
    await g.eval(`window.__hurt = []; window.__held = 0; window.__flew = []; { const C = G.combat, d = C.damagePlayer; C.damagePlayer = function (a, o) { if (a > 0 && !(o && o.src === 'aoe')) __hurt.push(Math.round(a)); return d.apply(this, arguments); }; } setInterval(() => { const b = G.bosses.active; if (b && b._th && Object.values(b._th).some((x) => x.visible)) __held++; for (const p of G.combat.projectiles) if (p.th && !__flew.includes(p.th)) __flew.push(p.th); }, 15); 1`);
    await h.eval(`window.__self = 0; window.__swapped = 0; window.__selfAt = []; { const C = G.combat, d = C.damagePlayer; C.damagePlayer = function (a, o) { if (a > 0 && !(o && o.src === 'aoe') && __air()) { if (G.Coop.swap) __swapped++; else { const q = o && o.pos, w = o && o.attacker, b = G.bosses.active, his = !!(b && w && (w === b || w === b.main || (b.parts || []).includes(w))); let bl = ''; try { bl = JSON.stringify(G.Blame.of(o || {}, '')); } catch (e) { /* not known */ } if (his && o.src !== 'dot' && o.src !== 'react') __self++; __selfAt.push([his ? 'guardian' : w && w.def ? w.def.name : w ? '?' : 'nobody', o && o.src, q ? +G.player.pos.distanceTo(q).toFixed(1) : null, bl, Object.keys(G.player.st || {}).filter((k) => G.player.st[k]).join(), b && b.act && (b.act.k || b.act.n || '')]); } } return d.apply(this, arguments); }; } 1`);
    const go = async (n, kind, field) => {
      await both(`window.__at = null; G.Run.field = () => '${field}'; G.bosses.forArea = () => G.Run.fixedBoss('${field}'); 1`); await g.eval('G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = "playing"; 1');
      await h.eval(`G.game.area = ${n} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.Coop.go(${n}, '${kind}'); 1`);
      await g.until(`G.game.area === ${n} && G.game.stage === '${kind}' && G.Coop.fpOk !== undefined`, 120000);
      for (const pg of [h, g]) await pg.running(null, 120000);
    };
    // the guest up in the air over (x, z), as high as the roof lets them
    const hang = (x, z) => g.eval(`(() => { const w = G.world, f = Math.max(0, w.floorBelow(${x}, 6, ${z})), r = G.Air.roof(new THREE.Vector3(${x}, f, ${z}), 30), u = Math.min(8, r - f - 2.3); window.__at = [${x}, f + u, ${z}]; return u; })()`);
    const stand = (x, z) => h.eval(`(() => { const w = G.world; window.__at = [${x}, Math.max(0, w.floorBelow(${x}, 6, ${z})) + 0.05, ${z}]; return 1; })()`);
    const fresh = () => both('for (const k of Object.keys(__saw)) delete __saw[k]; __who.length = 0; window.__sent && (__sent.length = 0); if (window.__hurt) { __hurt.length = __flew.length = 0; __held = 0; } window.__self = window.__swapped = 0; window.__selfAt = []; 1');
    const pic = async (name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await g.eval(`(() => { const b = G.bosses.list.find((q) => q && q.act) || G.bosses.active || G.bosses.list[0], P = G.player, c = b && b.pos; if (c) { const x = c.x - P.pos.x, z = c.z - P.pos.z; P.yaw = Math.atan2(-x, -z); P.pitch = -0.45; } return 1; })()`); await sleep(120); const t = Date.now(); await g.shot(path.join(SHOTS, name + '.png')); if (Date.now() - t > 1000) console.log(`     (the picture ${name} took ${Date.now() - t} ms)`); };
    for (const f of want.filter((x) => x !== 'hunt')) {
      await go(5, 'boss', f);
      await both('(() => { const w = G.world, x = w.bossGate ? w.bossGate.x : w.W / 2, z = (w.ledgeZ && !w.slideDoor ? w.ledgeZ - 1 : w.arenaD - 2) + 6.5; __at = [x, w.floorBelow(x, 6, z) + 0.05, z]; return 1; })()');
      await h.until('G.world._hallOpen === true', 15000).catch(() => {});
      const c = await J(h, '[G.world.arenaCenter.x, G.world.arenaCenter.z, G.world.arenaD]');
      for (const pg of [h, g]) await pg.eval(`(() => { const w = G.world; __at = [${c[0]}, Math.max(0, w.floorBelow(${c[0]}, 6, ${c[2] - 7})) + 0.05, ${c[2] - 7}]; return 1; })()`);
      await h.until('G.bosses.active && G.game.bossEngaged && G.bosses.active.state === "fight"', 60000); await fresh();
      const up = await hang(c[0] + 2, c[1] + 8); await stand(c[0] - 4, c[1] + 4);
      for (const way of await J(h, `(() => { const r = G.AirBoss.fb_${f}; return r.ways && r.ways.T && r.ways.T.byThrow ? ['T', 'B'] : ['']; })()`)) {
        await h.eval(`G.Air.only = '${way}' || null; 1`); if (way === 'B') await h.until('!__air()', 15000).catch(() => {}); await fresh(); const nm = f + (way ? ' ' + way : '');
        await h.until('(() => { const b = G.bosses.active, a = b && b.act; if (a && a.airB && a.on) { window.__plain = !!a.sp.plain; window.__thr = !!a.sp.byThrow; window.__own = !!a.sp.own; return a.ph > 0 || (G.Air.clock() - a.ts) > a.W * 0.7; } return false; })()', 60000).catch(() => {}); await pic(nm.replace(' ', '') + '_1'); await h.until('(() => { const a = (G.bosses.active || {}).act; return a && a.airB && a.ph > 0; })()', 6000).catch(() => {}); await pic(nm.replace(' ', '') + '_2');
        for (let i = 0; i < 100 && !(await h.eval('__sent.some((x) => x[0] === 1)')) && !(await g.eval('__hurt.length > 0')); i++) await sleep(300); await sleep(600);
        const a = await J(h, '[__saw, __who, __sent, __self, !!window.__plain, !!window.__thr, !!window.__own, __swapped, __selfAt]'), b = await J(g, '[__saw, __who, __hurt, __held, __flew]');
        if (!a[4]) check(up > 4 && a[0].airAim > 0 && b[0].airAim > 0 && b[0].airLock > 0, `${nm}: ${up.toFixed(1)} m up: the mark and the aim on both pages (host ${JSON.stringify(a[0])}, guest ${JSON.stringify(b[0])})`);
        else check(up > 4 && !b[0].airAim && (!a[5] || (b[4].length > 0 && (a[6] || b[3] > 0))), `${nm}: ${up.toFixed(1)} m up: thrown, no mark (${b[0].airAim || 0}); on the guest's page in the hand for ${b[3]} looks, in the air ${b[4]}`);
        check(b[1].every((w) => w === 1) && (a[2].some((x) => x[0] === 1) || b[2].length > 0) && !a[3], `${nm}: at the guest and nobody else, who is hurt (sent ${JSON.stringify(a[2].slice(0, 3))}, on its own page ${JSON.stringify(b[2].slice(0, 3))}; the host ${a[3]} ${JSON.stringify(a[8].slice(0, 6))}, in the guest's place ${a[7]})`);
      }
      await h.eval('G.Air.only = null; 1');
      await g.eval(`(() => { const w = G.world; __at = [__at[0], Math.max(0, w.floorBelow(__at[0], 6, __at[2])) + 0.05, __at[2]]; return 1; })()`); await sleep(4500);
      const rest = await g.eval('G.Air.marks().length'); check(rest === 0, `${f}: down again, no mark left on the guest's page (${rest})`);
    }
    if (want.includes('hunt')) {
      await go(16, 'elite', 'battlefield'); await both('window.__at = [G.world.spawn.x, G.world.spawn.y + 0.1, G.world.spawn.z]; 1');
      await h.until('G.bosses.list.filter((b) => b && b.hu).length >= 2', 30000); await h.eval('setInterval(() => { G.player.smokeT = 1; }, 100); 1'); await fresh();   // (the host unseen: they go for the guest)
      const p = await J(h, '(() => { const b = G.bosses.list.find((q) => q && q.hu), c = b.pos; for (let r = 7; r >= 3; r -= 0.5) for (let a = 0; a < 6.28; a += 0.2) { const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r; if (G.Hunt.inside(b, x, z)) return [x, z]; } return [c.x + 2, c.z]; })()');
      const up = await hang(p[0], p[1]); await g.until('__saw.haWind || __saw.htWind', 45000).catch(() => {}); await pic('hunt_1'); await g.until('__saw.haGo || __saw.htGo', 6000).catch(() => {}); await pic('hunt_2');
      await h.until('__sent.some((x) => x[0] === 1)', 30000).catch(() => {}); await sleep(900);
      const a = await J(h, '[__saw, __who, __sent]'), b = await J(g, '[__saw, __who]');
      check(up > 4 && ((b[0].airAim > 0 && b[0].airLock > 0 && b[0].haWind > 0 && b[0].haGo > 0 && b[0].haHit > 0 && a[0].haWind > 0) || (b[0].htWind > 0 && b[0].htGo > 0 && b[0].htHit > 0 && a[0].htWind > 0)), `hunt: the mark (none of what is thrown: hunt_throw.js), the thing let go and its end on the guest's page (host ${JSON.stringify(a[0])}, guest ${JSON.stringify(b[0])})`);
      check(b[1].every((w) => w === 1) && a[2].some((x) => x[0] === 1), `hunt: at the guest, who is hurt (${JSON.stringify(a[2].slice(0, 3))})`);
    }
    console.log('     the guest held up: ' + await g.eval("sessionStorage.getItem('__stall') || 'never'"));
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 2).join(' | ').slice(0, 400));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 2).join(' | ').slice(0, 400));
  } catch (e) { fails.push('the test itself'); console.error(e); for (const [n, p] of pages) console.log(n + ' page: ' + await p.eval(`JSON.stringify([location.href, sessionStorage.getItem('__bye'), sessionStorage.getItem('__stall'), G.game.state, G.Coop && G.Coop.role, window.__warns, Math.round(performance.now() / 1000), (document.body.innerText || '').slice(0, 200)])`).catch((x) => String(x)) + ' ' + p.errs.slice(-3).join(' | ').slice(0, 600)); } finally { ch.close(); srv.close(); }
  console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(fails.length ? `\nAIR BOSS TEST FAILED (${fails.length})\n  ` + fails.join('\n  ') : '\nAIR BOSS TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
